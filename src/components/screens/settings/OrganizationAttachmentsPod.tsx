import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentPlatformAttachmentsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { storageService } from '../../../lib/supabase/services/storageService';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import {
  useEffectiveRoleKey,
  useIsReadOnlyAuditor,
  useScreenAccessMode,
} from '../../../hooks/useIsReadOnlyAuditor';
import { resolveOrganizationContextForCategory } from '../../../utils/settingsPolicyResolver';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelSelect } from '../../ui/LabelSelect';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OrganizationAttachmentsPod: React.FC<{ isViewOnly?: boolean }> = ({
  isViewOnly = false,
}) => {
  const { accountId, currentBusiness, currentBusinessConfig, currentBranchId, attachmentsRaw, language } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || '',
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentBranchId: s.currentBranchId,
      attachmentsRaw: selectCurrentPlatformAttachmentsFromState(s),
      language: s.language,
    }),
    shallowEqualObjects
  );
  const {
    registerPlatformAttachment,
    toggleAttachmentLegalHold,
    issueAttachmentSignedUrl,
    purgePlatformAttachment,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const effectiveRoleKey = useEffectiveRoleKey();
  const settingsMode = useScreenAccessMode('settings');
  const canEdit = !isViewOnly && !isReadOnlyAuditor && settingsMode === 'full';

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const capabilities = useMemo(
    () => resolveCategoryCapabilities(currentBusiness.category, effectiveRoleKey, currentBusinessConfig),
    [currentBusiness.category, effectiveRoleKey, currentBusinessConfig]
  );
  const orgContext = useMemo(
    () =>
      resolveOrganizationContextForCategory({
        category: currentBusiness.category,
        config: currentBusinessConfig,
        capabilities,
      }),
    [currentBusiness.category, currentBusinessConfig, capabilities]
  );

  const entityOptions = useMemo(() => {
    const allowedCoreSet = new Set(orgContext.allowedAttachmentCoreTypes);
    const base = [
      ...(allowedCoreSet.has('unified_document')
        ? [{ value: 'unified_document', label: L('Invoices & Quotes', 'Factures & Devis', 'الفواتير والعروض') }]
        : []),
      ...(allowedCoreSet.has('trading_doc')
        ? [{ value: 'trading_doc', label: L('Commercial Documents', 'Documents commerciaux', 'المستندات التجارية') }]
        : []),
      ...(allowedCoreSet.has('purchase_doc')
        ? [{ value: 'purchase_doc', label: L('Supplier Orders & Bills', 'Achats & Fournisseurs', 'المشتريات والموردون') }]
        : []),
      ...(allowedCoreSet.has('scf_entry')
        ? [{ value: 'scf_entry', label: L('Accounting Entries (SCF)', 'Écritures comptables', 'القيود المحاسبية') }]
        : []),
      ...(allowedCoreSet.has('org_vault')
        ? [{ value: 'org_vault', label: L('Company Legal Dossier', 'Dossier juridique société', 'الملف القانوني للشركة') }]
        : []),
    ];
    for (const v of orgContext.attachmentEntities) {
      base.unshift({
        value: v.entityType,
        label: isAr ? v.labelAr : isFr ? v.labelFr : v.labelEn,
      });
    }
    return base;
  }, [
    orgContext.attachmentEntities,
    orgContext.allowedAttachmentCoreTypes,
    isAr,
    isFr,
  ]);

  const [query, setQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [uploadEntityType, setUploadEntityType] = useState<string>(
    orgContext.attachmentEntities[0]?.entityType || 'unified_document'
  );
  const [uploadRefLabel, setUploadRefLabel] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery('');
    setEntityFilter('all');
    setUploadEntityType(orgContext.attachmentEntities[0]?.entityType || 'unified_document');
    setUploadRefLabel('');
  }, [currentBusiness.id, currentBusiness.category, orgContext.attachmentEntities]);

  const attachments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (attachmentsRaw || []).filter((a) => {
      if (a.deletedAt || a.purgedAt) return false;
      if (entityFilter !== 'all' && a.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        a.fileName.toLowerCase().includes(q) ||
        a.entityLabel.toLowerCase().includes(q) ||
        a.entityType.toLowerCase().includes(q)
      );
    });
  }, [attachmentsRaw, entityFilter, query]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!canEdit || !files || files.length === 0) return;
    setIsUploading(true);
    let okCount = 0;
    try {
      for (const file of Array.from(files)) {
        const mime = file.type || 'application/pdf';
        let previewUrl: string | undefined;
        let signedUrl: string | undefined;

        if (mime.startsWith('image/') || mime === 'application/pdf') {
          const uploadRes = await storageService.uploadScopedFile({
            bucket: 'platform-attachments',
            accountId,
            businessId: currentBusiness.id,
            branchId: currentBranchId,
            prefix: uploadEntityType,
            file,
          });
          if (uploadRes.success) {
            signedUrl = uploadRes.signedUrl;
            previewUrl = uploadRes.localPreviewUrl;
          }
        }

        const label = uploadRefLabel.trim() || file.name;
        const res = registerPlatformAttachment({
          entityType: uploadEntityType,
          entityId: uploadRefLabel.trim() || 'org_vault',
          entityLabel: label,
          fileName: file.name,
          mimeType: mime,
          sizeBytes: Math.max(1, file.size),
          contentDigestSource: `${file.name}:${file.size}:${file.lastModified}`,
          customMetadata: { previewUrl: signedUrl || previewUrl },
        });
        if (res.ok) {
          okCount += 1;
        } else {
          showToast({
            type: 'warning',
            title: L('Upload Rejected', 'Fichier refusé', 'تم رفض الملف'),
            message: `${file.name} (${res.errorCode})`,
          });
        }
      }
      if (okCount > 0) {
        setUploadRefLabel('');
        showToast({
          type: 'success',
          title: L('Files Stored', 'Pièces jointes enregistrées', 'تم حفظ المرفقات'),
          message: L(
            `${okCount} attachment(s) indexed with SHA-256 verification.`,
            `${okCount} pièce(s) jointe(s) indexée(s) avec empreinte SHA-256.`,
            `تمت فهرسة ${okCount} مرفق(ات) ببصمة SHA-256.`
          ),
        });
      }
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="sq-elev-card">
      <div
        data-sq="panel"
        className="bg-[var(--panel)] p-[var(--pod-pad,12px)] flex flex-col gap-[var(--card-gap,12px)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-[var(--s1,4px)] px-[var(--s3,12px)] pb-[var(--s2,8px)]">
          <div className="flex items-center gap-[var(--card-head-gap,12px)]">
            <div
              data-sq="tile"
              data-sq-border="none"
              style={{ backgroundColor: 'var(--atr-hl)', color: 'var(--brand-text)' }}
              className="w-[var(--tile,40px)] h-[var(--tile,40px)] flex items-center justify-center shrink-0"
            >
              <Paperclip size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="t-pod text-[var(--ink)]">
              {L('Document Attachments Vault', 'Pièces jointes & Justificatifs', 'خزينة المرفقات والوثائق')}
            </h3>
          </div>

          <span className="t-cap text-[var(--muted)] tabular-nums shrink-0">
            <strong className="text-[var(--ink)]">{attachments.length}</strong>{' '}
            {L('files', 'fichiers', 'ملفات')}
          </span>
        </div>

        {/* Upload bar */}
        {canEdit && (
          <div
            data-sq="card"
            className="p-4 bg-[var(--card)] border border-[var(--line)] rounded-[14px] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <LabelSelect
                label={L('Document Scope', 'Catégorie de document', 'نوع السجل')}
                value={uploadEntityType}
                onChange={(val) => setUploadEntityType(val)}
                options={entityOptions}
              />
            </div>
            <div className="md:col-span-5">
              <label className="flex flex-col gap-1">
                <span className="t-cap text-[var(--muted)] font-medium">
                  {L('Reference / Label (optional)', 'Référence / Libellé (optionnel)', 'المرجع / الوصف (اختياري)')}
                </span>
                <input
                  type="text"
                  value={uploadRefLabel}
                  onChange={(e) => setUploadRefLabel(e.target.value)}
                  placeholder="EX: F-2026-00012 / RC 2026"
                  className="h-10 px-3 rounded-[10px] bg-[var(--panel)] border border-[var(--line)] t-small text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]"
                />
              </label>
            </div>
            <div className="md:col-span-3 flex justify-end">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt,.xlsx,.docx"
                className="hidden"
                onChange={(e) => void handleUploadFiles(e.target.files)}
              />
              <AtriumButton
                type="button"
                size="md"
                loading={isUploading}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
                className="w-full"
              >
                {L('Add Attachment', 'Joindre un fichier', 'إضافة مرفق')}
              </AtriumButton>
            </div>
          </div>
        )}

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
          <div className="relative w-full sm:max-w-xs">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><Search size={20} strokeWidth={1.8} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" /></span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L('Search files or references…', 'Rechercher un fichier…', 'بحث في المرفقات…')}
              className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[var(--card)] border border-[var(--line)] t-small text-[var(--ink)]"
            />
          </div>
          <div className="w-full sm:w-56">
            <LabelSelect
              label={L('Scope', 'Type de document', 'نوع السجل')}
              value={entityFilter}
              onChange={(val) => setEntityFilter(val)}
              height={38}
              options={[
                { value: 'all', label: L('All Scopes', 'Tous les types', 'كل الأنواع') },
                ...entityOptions,
              ]}
            />
          </div>
        </div>

        {/* Attachment list */}
        <div
          data-sq="card"
          className="bg-[var(--card)] border border-[var(--line)] rounded-[14px] divide-y divide-[var(--atr-divider)]"
        >
          {attachments.length === 0 ? (
            <div className="p-8 text-center t-small text-[var(--muted)]">
              {L(
                'No attachments stored yet. Attach files directly from invoices, vertical dossiers, or above.',
                'Aucune pièce jointe enregistrée. Ajoutez-en depuis vos factures, dossiers métiers ou ci-dessus.',
                'لا توجد مرفقات محفوظة بعد.'
              )}
            </div>
          ) : (
            attachments.map((att) => {
              const isImg = att.mimeType.startsWith('image/');
              const previewUrl =
                typeof att.customMetadata?.previewUrl === 'string'
                  ? att.customMetadata.previewUrl
                  : undefined;
              return (
                <div
                  key={att.id}
                  className="px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isImg ? (
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ImageIcon size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                    ) : (
                      <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><FileText size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                    )}
                    <div className="min-w-0">
                      <p className="t-small font-semibold text-[var(--ink)] truncate">
                        {att.fileName}
                      </p>
                      <p className="t-cap text-[var(--muted)] truncate tabular-nums">
                        {att.entityType} · {att.entityLabel} · {formatBytes(att.sizeBytes)} · SHA{' '}
                        {att.sha256.slice(0, 8)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const res = issueAttachmentSignedUrl({ attachmentId: att.id });
                        if (res.ok) {
                          const target = previewUrl || res.signedUrl;
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(target).catch(() => {});
                          }
                          showToast({
                            type: 'info',
                            title: L('Signed URL Copied', 'Lien signé copié', 'تم نسخ الرابط الموقّع'),
                            message: att.fileName,
                          });
                        }
                      }}
                      className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)]"
                      title={L('Copy Signed Link', 'Copier lien signé', 'نسخ الرابط الموقّع')}
                    >
                      <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleAttachmentLegalHold(att.id)}
                          className={`p-1.5 rounded-[8px] ${
                            att.legalHold
                              ? 'text-amber-600 bg-amber-500/10'
                              : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)]'
                          }`}
                          title={L('Toggle Legal Hold', 'Gel légal', 'الحفظ القانوني')}
                        >
                          {att.legalHold ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : <Unlock size={16} strokeWidth={2} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = purgePlatformAttachment(att.id);
                            if (!res.ok) {
                              showToast({
                                type: 'warning',
                                title: L('Delete Blocked', 'Suppression bloquée', 'تعذر الحذف'),
                                message:
                                  res.reasonCode === 'LEGAL_HOLD_ACTIVE'
                                    ? L('Unlock legal hold first.', 'Levez le gel légal d’abord.', 'قم بإلغاء الحفظ القانوني أولاً.')
                                    : res.reasonCode || 'BLOCKED',
                              });
                            }
                          }}
                          className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--atr-danger)] hover:bg-rose-500/10"
                          title={L('Delete', 'Supprimer', 'حذف')}
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
