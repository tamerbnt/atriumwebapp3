import React, { useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Plus,
  Trash2,
  Unlock,
  ExternalLink,
} from 'lucide-react';
import { useEntityAttachments } from '../../../hooks/useOrganizationGovernance';
import {
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { AtriumButton } from '../../ui/AtriumButton';
import { storageService } from '../../../lib/supabase/services/storageService';

interface EntityAttachmentsPodProps {
  entityType: string;
  entityId?: string | null;
  entityLabel: string;
  title?: string;
  compact?: boolean;
  readOnly?: boolean;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const EntityAttachmentsPod: React.FC<EntityAttachmentsPodProps> = ({
  entityType,
  entityId,
  entityLabel,
  title,
  compact = false,
  readOnly = false,
}) => {
  const { accountId, currentBusiness, currentBranchId, language } = useAtriumSelector(
    (s) => ({
      accountId: s.account?.id || '',
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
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

  const resolvedId = (entityId || '').trim() || 'draft_pending';
  const attachments = useEntityAttachments(entityType, resolvedId);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const handleFilesSelected = async (files: FileList | null) => {
    if (readOnly || !files || files.length === 0) return;
    setIsUploading(true);
    let addedCount = 0;
    try {
      for (const file of Array.from(files)) {
        const mime = file.type || 'application/pdf';
        let previewDataUrl: string | undefined;
        let storageSignedUrl: string | undefined;

        if (mime.startsWith('image/') || mime === 'application/pdf') {
          const uploadRes = await storageService.uploadScopedFile({
            bucket: 'platform-attachments',
            accountId,
            businessId: currentBusiness?.id || '',
            branchId: currentBranchId,
            prefix: entityType,
            file,
          });
          if (uploadRes.success) {
            storageSignedUrl = uploadRes.signedUrl;
            previewDataUrl = uploadRes.localPreviewUrl;
          }
        }

        const res = registerPlatformAttachment({
          entityType,
          entityId: resolvedId,
          entityLabel: entityLabel || resolvedId,
          fileName: file.name,
          mimeType: mime,
          sizeBytes: Math.max(1, file.size),
          contentDigestSource: `${file.name}:${file.size}:${file.lastModified}`,
          customMetadata: {
            previewUrl: storageSignedUrl || previewDataUrl,
          },
        });

        if (res.ok) {
          addedCount += 1;
        } else {
          showToast({
            type: 'warning',
            title: L('Attachment Rejected', 'Pièce jointe refusée', 'تم رفض المرفق'),
            message: `${file.name} (${res.errorCode})`,
          });
        }
      }
      if (addedCount > 0) {
        showToast({
          type: 'success',
          title: L('Attachments Added', 'Pièces jointes ajoutées', 'تمت إضافة المرفقات'),
          message: L(
            `${addedCount} file(s) attached.`,
            `${addedCount} fichier(s) joint(s).`,
            `تم إرفاق ${addedCount} ملف(ات).`
          ),
        });
      }
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenAttachment = (attId: string, existingPreview?: string) => {
    const res = issueAttachmentSignedUrl({ attachmentId: attId });
    if (!res.ok) {
      showToast({
        type: 'error',
        title: L('Access Blocked', 'Accès bloqué', 'تم حظر الوصول'),
        message: res.errorCode,
      });
      return;
    }
    const targetUrl = existingPreview || res.signedUrl;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(targetUrl).catch(() => {});
    }
    showToast({
      type: 'info',
      title: L('Signed Link Ready', 'Lien signé prêt', 'الرابط الموقّع جاهز'),
      message: L(
        `Copied secure access link (expires ${new Date(res.expiresAt).toLocaleTimeString()}).`,
        `Lien sécurisé copié (expire à ${new Date(res.expiresAt).toLocaleTimeString()}).`,
        `تم نسخ الرابط الآمن.`
      ),
    });
  };

  const handleDeleteAttachment = (attId: string) => {
    if (readOnly) return;
    setRemovingId(attId);
    try {
      const res = purgePlatformAttachment(attId);
      if (!res.ok) {
        showToast({
          type: 'warning',
          title: L('Cannot Remove', 'Suppression bloquée', 'تعذر الحذف'),
          message:
            res.reasonCode === 'LEGAL_HOLD_ACTIVE'
              ? L(
                  'Legal hold is active on this file. Unlock it before deleting.',
                  'Conservation légale active sur ce fichier. Déverrouillez-la d’abord.',
                  'الحفظ القانوني مفعل على هذا الملف. قم بإلغائه أولاً.'
                )
              : res.reasonCode || 'PURGE_BLOCKED',
        });
      }
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      data-sq="card"
      className={`${compact ? 'p-3' : 'p-4'} bg-[var(--panel)] border border-[var(--line)] rounded-[14px] flex flex-col gap-3`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Paperclip size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
          <span className="t-small font-semibold text-[var(--ink)] truncate">
            {title || L('Attachments', 'Pièces jointes', 'المرفقات')}
          </span>
          <span className="t-cap text-[var(--muted)] tabular-nums">
            · {attachments.length}
          </span>
        </div>
        {!readOnly && (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt,.xlsx,.docx"
              className="hidden"
              onChange={(e) => void handleFilesSelected(e.target.files)}
            />
            <AtriumButton
              type="button"
              variant="outline"
              size="sm"
              loading={isUploading}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => fileInputRef.current?.click()}
            >
              {L('Attach File', 'Joindre un fichier', 'إرفاق ملف')}
            </AtriumButton>
          </div>
        )}
      </div>

      {attachments.length === 0 ? (
        <p className="t-cap text-[var(--muted)]">
          {L(
            'PDF, images, spreadsheets or signed receipts attached to this record.',
            'PDF, images, justificatifs ou devis signés liés à ce dossier.',
            'ملفات PDF أو صور أو مستندات مرفقة بهذا السجل.'
          )}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {attachments.map((att) => {
            const isImg = att.mimeType.startsWith('image/');
            const previewUrl =
              typeof att.customMetadata?.previewUrl === 'string'
                ? att.customMetadata.previewUrl
                : undefined;
            return (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--line)]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isImg ? (
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ImageIcon size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                  ) : (
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--muted)]"><FileText size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                  )}
                  <div className="min-w-0">
                    <p className="t-small font-medium text-[var(--ink)] truncate">{att.fileName}</p>
                    <p className="t-cap text-[var(--muted)] tabular-nums truncate">
                      {formatBytes(att.sizeBytes)} · SHA {att.sha256.slice(0, 8)}
                      {att.legalHold
                        ? ` · ${L('Legal hold', 'Gel légal', 'حفظ قانوني')}`
                        : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title={L('Signed Link', 'Lien signé', 'رابط آمن')}
                    onClick={() => handleOpenAttachment(att.id, previewUrl)}
                    className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors"
                  >
                    <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        title={
                          att.legalHold
                            ? L('Release Legal Hold', 'Lever le gel légal', 'إلغاء الحفظ القانوني')
                            : L('Enable Legal Hold', 'Activer le gel légal', 'تفعيل الحفظ القانوني')
                        }
                        onClick={() => toggleAttachmentLegalHold(att.id)}
                        className={`p-1.5 rounded-[8px] transition-colors ${
                          att.legalHold
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12'
                            : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        {att.legalHold ? <Lock size={16} strokeWidth={2} aria-hidden="true" /> : <Unlock size={16} strokeWidth={2} aria-hidden="true" />}
                      </button>
                      <button
                        type="button"
                        disabled={removingId === att.id}
                        title={L('Remove Attachment', 'Supprimer', 'حذف')}
                        onClick={() => handleDeleteAttachment(att.id)}
                        className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--atr-danger)] hover:bg-rose-500/12 transition-colors disabled:opacity-40"
                      >
                        <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
