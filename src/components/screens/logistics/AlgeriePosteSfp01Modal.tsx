import React, { useEffect, useState, useMemo } from 'react';
import { Copy, Download, Check, X, Building2, AlertTriangle } from 'lucide-react';
import { showToast, useAtriumSelector } from '../../../services/store';
import { MerchantRemittanceBatch } from '../../../types';
import { formatCcpSfp01Line } from '../../../utils/logisticsRules';
import { validateRemittanceCcpBatch } from '../../../utils/logisticsDepth';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell } from '../../ui/kinetic';

interface AlgeriePosteSfp01ModalProps {
  isOpen: boolean;
  onClose: () => void;
  batches: MerchantRemittanceBatch[];
}

export const AlgeriePosteSfp01Modal: React.FC<AlgeriePosteSfp01ModalProps> = ({
  isOpen,
  onClose,
  batches,
}) => {
  const language = useAtriumSelector((s) => s.language);
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) setCopied(false);
  }, [isOpen]);

  const validation = useMemo(() => validateRemittanceCcpBatch(batches), [batches]);

  // Generate ASCII lines for valid batches
  const lines = validation.validBatches.map((b) =>
    formatCcpSfp01Line({
      centerCode: '20000',
      ccpAccount: b.ccpAccount,
      ccpKey: b.ccpKey,
      amountCentimes: Math.round(b.netPayoutDzd * 100),
      merchantName: b.merchantName,
    })
  );

  const fullText = lines.join('\n');
  const totalNet = batches.reduce((acc, b) => acc + b.netPayoutDzd, 0);

  const handleCopy = () => {
    if (!validation.isValid) return;
    navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast(
      isAr ? 'تم نسخ ملف التحويل البريدي إلى الحافظة' : 'Texte SFP 01 copié dans le presse-papier',
      'success'
    );
  };

  const handleDownload = () => {
    if (!validation.isValid) return;
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SFP01_ALGERIE_POSTE_${new Date().toISOString().split('T')[0]}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(
      isAr ? 'تم تحميل ملف SFP 01 بنجاح' : 'Fichier SFP 01 Algérie Poste téléchargé',
      'success'
    );
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      scrimClassName="bg-black/60"
      ariaLabel={isAr ? 'تصدير ملف بريد الجزائر CCP SFP 01 / B1' : 'Export Fichier Algérie Poste CCP (SFP 01 / B1)'}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] w-full [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--atr-divider)] px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-semibold"
            >
              <Building2 size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {isAr ? 'تصدير ملف بريد الجزائر CCP SFP 01 / B1' : 'Export Fichier Algérie Poste CCP (SFP 01 / B1)'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div
            data-sq="card"
            data-sq-border="none"
            className="p-4 bg-[var(--panel)] flex items-center justify-between"
          >
            <div>
              <span className="t-cap text-[var(--muted)] block">
                {isAr ? 'المتاجر المشمولة بالدفعة' : 'Commerçants dans le lot'}
              </span>
              <span className="t-label font-semibold text-[var(--ink)]">
                {batches.length} {isAr ? 'تحويلات تجارية' : 'virements marchands'}
              </span>
            </div>
            <div className="text-end">
              <span className="t-cap text-[var(--muted)] block">
                {isAr ? 'إجمالي مستحقات الدفعة' : 'Total Net à Verser'}
              </span>
              <span className="t-pod font-semibold tabular-nums text-[var(--brand-text)]">
                {formatMoney(totalNet, businessCurrency)}
              </span>
            </div>
          </div>

          {validation.invalidIssues.length > 0 && (
            <div
              data-sq="card"
              className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-[var(--rad-ctl)] space-y-1.5 text-red-700 dark:text-red-300 t-cap"
            >
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
                <span>
                  {isAr
                    ? 'التصدير محظور: حسابات CCP غير صالحة (مفتاح Clé 97 خاطئ)'
                    : 'Export SFP 01 bloqué : erreur de contrôle Clé CCP 97'}
                </span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-xs">
                {validation.invalidIssues.map((iss) => (
                  <li key={iss.batchId}>
                    <strong>{iss.batchNumber}</strong> ({iss.merchantName}) — {iss.error}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between t-cap text-[var(--muted)] px-1">
              <span>Structure: Centre(5) + Compte(10) + Clé(2) + Centimes(12) + Nom(30)</span>
              <span className="tabular-nums">{lines.length} lignes valides</span>
            </div>
            <pre
              data-sq="card"
              data-sq-border="none"
              data-surface="dark"
              className="p-4 bg-[#191716] text-emerald-400 tabular-nums t-cap overflow-x-auto whitespace-pre selection:bg-emerald-900 leading-relaxed"
            >
              {fullText || (isAr ? 'لا توجد أسطر صالحة للتصدير' : 'Aucune ligne valide pour export')}
            </pre>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] shrink-0">
          <AtriumButton
            variant="outline"
            size="sm"
            disabled={!validation.isValid}
            onClick={handleCopy}
            icon={copied ? <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Check size={16} strokeWidth={2} aria-hidden="true" /></span> : <Copy size={16} strokeWidth={2} aria-hidden="true" />}
          >
            {copied ? (isAr ? 'تم النسخ!' : 'Copié !') : isAr ? 'نسخ النص' : 'Copier ASCII'}
          </AtriumButton>

          <div className="flex items-center gap-2">
            <AtriumButton variant="ghost" size="sm" onClick={onClose}>
              {isAr ? 'إغلاق' : 'Fermer'}
            </AtriumButton>
            <AtriumButton
              variant="primary"
              size="sm"
              disabled={!validation.isValid}
              onClick={handleDownload}
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {isAr ? 'تحميل ملف TXT' : 'Télécharger Fichier .txt'}
            </AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
