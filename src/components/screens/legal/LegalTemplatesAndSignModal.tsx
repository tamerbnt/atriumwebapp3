import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileSignature, UploadCloud, ShieldCheck, X, Eraser, Check } from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';
import { showToast } from '../../../services/store';
import {
  computeSha256Hex,
  interpolateLegalTemplate,
  validateSignatureSvg,
  validateVaultUploadFile,
} from '../../../utils/legalDepth';
import { legalService } from '../../../lib/supabase';
import { t } from '../../../utils/i18n';
import type {
  SupportedLanguage as Language,
  LegalConfidentialityLevel,
  LegalDocTemplate,
  LegalMatter,
  LegalSignedDocument,
} from '../../../types';

interface LegalTemplatesAndSignModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  accountId: string;
  businessId: string;
  branchId: string;
  staffId: string;
  activeRoleScope: 'avocat' | 'notaire' | 'comptable' | 'secretaire';
  matters: LegalMatter[];
  templates: LegalDocTemplate[];
  onSealVaultDocument: (doc: LegalSignedDocument) => void;
}

export const LegalTemplatesAndSignModal: React.FC<LegalTemplatesAndSignModalProps> = ({
  isOpen,
  onClose,
  language,
  accountId,
  businessId,
  branchId,
  staffId,
  activeRoleScope,
  matters,
  templates,
  onSealVaultDocument,
}) => {
  const [mode, setMode] = useState<'template' | 'upload'>('template');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || '');
  const [selectedMatterId, setSelectedMatterId] = useState<string>(matters[0]?.id || '');
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [docTitle, setDocTitle] = useState('');
  const [confidentiality, setConfidentiality] = useState<LegalConfidentialityLevel>('Internal');
  const [signedByName, setSignedByName] = useState('Maître Titulaire');
  const [portalShared, setPortalShared] = useState(false);

  // SVG Pointer Signature Pad
  const [paths, setPaths] = useState<string[]>([]);
  const currentPathRef = useRef<string>('');
  const drawingRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Upload tab state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadShaPreview, setUploadShaPreview] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [isSealing, setIsSealing] = useState(false);
  const templatesRef = useRef(templates);
  templatesRef.current = templates;
  const mattersRef = useRef(matters);
  mattersRef.current = matters;

  useEffect(() => {
    if (!isOpen) return;
    setMode('template');
    setSelectedTemplateId(templatesRef.current[0]?.id || '');
    setSelectedMatterId(mattersRef.current[0]?.id || '');
    setVarValues({});
    setDocTitle('');
    setConfidentiality('Internal');
    setSignedByName('Maître Titulaire');
    setPortalShared(false);
    setPaths([]);
    currentPathRef.current = '';
    drawingRef.current = false;
    setUploadFile(null);
    setUploadError(null);
    setUploadShaPreview('');
    setUploading(false);
    setIsSealing(false);
  }, [isOpen]);

  const selectedTemplate = useMemo(
    () => templates.find((tpl) => tpl.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const selectedMatter = useMemo(
    () => matters.find((m) => m.id === selectedMatterId),
    [matters, selectedMatterId]
  );

  const mergedVars = useMemo(() => {
    return {
      cabinet_name: 'Atrium Legal & Conseil',
      matter_number: selectedMatter?.matterNumber || 'DOS-2026',
      client_name: selectedMatter?.clientName || 'Mandant',
      adverse_party: selectedMatter?.adversePartyName || 'Partie Adverse',
      court_name: selectedMatter?.courtJurisdiction || 'Tribunal de Sidi M’hamed',
      chamber: selectedMatter?.chamber || 'Chambre Commerciale',
      amount_dzd: String(selectedMatter?.retainerAmountDzd || 150000),
      due_days: '8',
      ...varValues,
    };
  }, [selectedMatter, varValues]);

  const renderedPreview = useMemo(() => {
    if (!selectedTemplate) return { rendered: '', unresolvedTokens: [] };
    return interpolateLegalTemplate(selectedTemplate.bodyTemplate, mergedVars);
  }, [selectedTemplate, mergedVars]);

  const getLocalPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    drawingRef.current = true;
    const pt = getLocalPoint(e);
    currentPathRef.current = `M ${pt.x} ${pt.y}`;
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return;
    const pt = getLocalPoint(e);
    currentPathRef.current += ` L ${pt.x} ${pt.y}`;
    setPaths((prev) => [...prev.slice(0, -1), currentPathRef.current]);
    if (paths.length === 0) {
      setPaths([currentPathRef.current]);
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (currentPathRef.current) {
      setPaths((prev) => {
        const last = prev[prev.length - 1];
        if (last === currentPathRef.current) return prev;
        return [...prev, currentPathRef.current];
      });
      currentPathRef.current = '';
    }
  };

  const buildSvgMarkup = () => {
    const pathTags = paths
      .map((d) => `<path d="${d}" fill="none" stroke="#065f46" stroke-width="2.2" stroke-linecap="round" />`)
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 120">${pathTags}</svg>`;
  };

  const handleSealTemplateDocument = () => {
    if (isSealing) return;
    const svgMarkup = buildSvgMarkup();
    const sigCheck = validateSignatureSvg(svgMarkup);
    if (!sigCheck.valid) {
      showToast(sigCheck.reason || t('legal_depth_signature_required', language), 'error');
      return;
    }

    setIsSealing(true);
    try {
      const title = docTitle.trim() || selectedTemplate?.title || 'Acte Signé';
      const fullContent = `${title}\n\n${renderedPreview.rendered}\n\nSignedBy:${signedByName}\n${svgMarkup}`;
      const sha256Hash = computeSha256Hex(fullContent);
      const nowIso = new Date().toISOString();

      onSealVaultDocument({
        id: `vlt_${Date.now().toString(36)}`,
        accountId,
        businessId,
        branchId,
        staffId,
        matterId: selectedMatter?.id,
        matterReference: selectedMatter?.matterNumber || 'DOSSIER-CABINET',
        vaultCode: `VLT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        title,
        docCategory: 'ActeSigné',
        roleScope: activeRoleScope,
        vaultStatus:
          confidentiality === 'SecretDefense' || confidentiality === 'Restricted'
            ? 'Confidential'
            : confidentiality === 'NotarialMinute'
            ? 'MinuteOfficielle'
            : 'OriginalScanned',
        confidentialityLevel: confidentiality,
        sha256Hash,
        mimeType: 'text/plain',
        fileSizeBytes: new TextEncoder().encode(fullContent).length,
        templateId: selectedTemplate?.id,
        renderedBody: renderedPreview.rendered,
        signatureSvg: svgMarkup,
        signedByName: signedByName.trim() || 'Maître',
        signedAt: nowIso,
        isPortalShared: portalShared,
        depositDate: nowIso.split('T')[0],
        createdAt: nowIso,
      });

      showToast(t('legal_depth_doc_sealed_ok', language), 'success');
      onClose();
    } finally {
      setIsSealing(false);
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setUploadError(null);
    setUploadShaPreview('');
    if (!file) {
      setUploadFile(null);
      return;
    }
    const validation = validateVaultUploadFile({
      name: file.name,
      size: file.size,
      type: file.type,
    });
    if (!validation.ok) {
      setUploadFile(null);
      setUploadError(validation.reason || 'Fichier non valide');
      return;
    }
    setUploadFile(file);
    if (!docTitle.trim()) setDocTitle(file.name);
    const buf = new Uint8Array(await file.arrayBuffer());
    setUploadShaPreview(computeSha256Hex(buf));
  };

  const handleUploadAndSeal = async () => {
    if (uploading) return;
    if (!uploadFile) {
      showToast(t('legal_depth_select_file_first', language), 'error');
      return;
    }
    setUploading(true);
    try {
      const res = await legalService.uploadVaultDocumentFile({
        branchId,
        file: uploadFile,
      });
      if (!res.ok || !res.sha256Hash) {
        setUploadError(res.reason || 'Échec du contrôle du fichier');
        return;
      }
      const nowIso = new Date().toISOString();
      onSealVaultDocument({
        id: `vlt_${Date.now().toString(36)}`,
        accountId,
        businessId,
        branchId,
        staffId,
        matterId: selectedMatter?.id,
        matterReference: selectedMatter?.matterNumber || 'DOSSIER-CABINET',
        vaultCode: `VLT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        title: docTitle.trim() || uploadFile.name,
        docCategory: 'PièceNumérisée',
        roleScope: activeRoleScope,
        vaultStatus:
          confidentiality === 'SecretDefense' || confidentiality === 'Restricted'
            ? 'Confidential'
            : 'OriginalScanned',
        confidentialityLevel: confidentiality,
        storageBucket: 'legal-vault',
        storagePath: res.storagePath,
        fileUrl: res.fileUrl,
        sha256Hash: res.sha256Hash,
        fileSizeBytes: uploadFile.size,
        mimeType: uploadFile.type,
        isPortalShared: portalShared,
        depositDate: nowIso.split('T')[0],
        createdAt: nowIso,
      });
      showToast(t('legal_depth_upload_sealed_ok', language), 'success');
      onClose();
    } finally {
      setUploading(false);
    }
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      zIndexClass="z-50"
      scrimClassName="bg-black/55"
      ariaLabel={t('legal_depth_vault_studio_title', language)}
    >
      <div
        dir={language === 'ar' ? 'rtl' : 'ltr'}
        data-testid="legal-templates-sign-modal"
        data-sq="panel"
        data-sq-border="solid"
        className="w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] max-h-[92dvh] overflow-hidden flex flex-col"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-9 h-9 shrink-0 bg-emerald-500/15 text-[var(--ok-fg)] flex items-center justify-center"
            >
              <ShieldCheck size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <h3 className="t-card font-semibold text-[var(--ink)] truncate">
              {t('legal_depth_vault_studio_title', language)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="close-vault-studio"
            className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <LiveSegmentedControl
            size="sm"
            value={mode}
            onChange={(v) => setMode(v === 'upload' ? 'upload' : 'template')}
            options={[
              {
                value: 'template',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <FileSignature size={15} strokeWidth={2} aria-hidden="true" />
                    {t('legal_depth_tab_template_sign', language)}
                  </span>
                ),
              },
              {
                value: 'upload',
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <UploadCloud size={15} strokeWidth={2} aria-hidden="true" />
                    {t('legal_depth_tab_file_upload', language)}
                  </span>
                ),
              },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <LabelSelect
              label={t('legal_depth_matter_label', language)}
              value={selectedMatterId}
              onChange={(val) => setSelectedMatterId(String(val))}
              options={matters.map((m) => ({
                value: m.id,
                label: `${m.matterNumber} — ${m.clientName}`,
              }))}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              label={t('legal_depth_confidentiality_label', language)}
              value={confidentiality}
              onChange={(val) => setConfidentiality(String(val) as LegalConfidentialityLevel)}
              options={[
                { value: 'PublicClient', label: 'PublicClient (Portail Client)' },
                { value: 'Internal', label: 'Internal (Cabinet)' },
                { value: 'Restricted', label: 'Restricted (Restreint)' },
                { value: 'SecretDefense', label: 'SecretDefense (Secret Défense)' },
                { value: 'NotarialMinute', label: 'NotarialMinute (Minute Notariale)' },
              ]}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              label={t('legal_depth_doc_title_label', language)}
              value={docTitle}
              onChange={setDocTitle}
              placeholder={selectedTemplate?.title || 'Intitulé du document'}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <label className="inline-flex items-center gap-2 t-cap text-[var(--atr-ink-2)] cursor-pointer">
            <input
              type="checkbox"
              checked={portalShared}
              onChange={(e) => setPortalShared(e.target.checked)}
              className="rounded border-stone-300 accent-[var(--pri)]"
            />
            <span>{t('legal_depth_share_client_portal', language)}</span>
          </label>

          {mode === 'template' ? (
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <LabelSelect
                  label={t('legal_depth_choose_template', language)}
                  value={selectedTemplate?.id || ''}
                  onChange={(val) => setSelectedTemplateId(String(val))}
                  options={templates.map((tpl) => ({
                    value: tpl.id,
                    label: `${tpl.code} — ${tpl.title}`,
                  }))}
                  width="100%"
                  height={40}
                  corner={12}
                />
                <LabelInput
                  label={t('legal_depth_signatory_name', language)}
                  value={signedByName}
                  onChange={setSignedByName}
                  width="100%"
                  height={40}
                  corner={12}
                />
              </div>

              {selectedTemplate && selectedTemplate.variables.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {selectedTemplate.variables.map((v) => (
                    <LabelInput
                      key={v}
                      label={v}
                      value={varValues[v] ?? (mergedVars as Record<string, string>)[v] ?? ''}
                      onChange={(val) => setVarValues((p) => ({ ...p, [v]: val }))}
                      width="100%"
                      height={40}
                      corner={12}
                    />
                  ))}
                </div>
              )}

              <pre className="p-3.5 rounded-[var(--r-ctl,12px)] border border-[var(--atr-divider)] bg-[var(--panel)] t-cap text-[var(--ink)] whitespace-pre-wrap font-sans max-h-40 overflow-y-auto">
                {renderedPreview.rendered}
              </pre>

              <div className="pt-3 border-t border-[var(--atr-divider)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="t-small font-semibold text-[var(--ink)]">
                    {t('legal_depth_signature_pad_label', language)}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setPaths(['M 24 72 Q 80 30 140 68 T 245 58'])}
                      className="t-cap font-semibold text-[var(--brand-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t('legal_depth_signature_paraph_quick', language)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaths([])}
                      className="inline-flex items-center gap-1 t-cap text-[var(--muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eraser size={15} strokeWidth={2} aria-hidden="true" />
                      {t('legal_depth_clear_sig', language)}
                    </button>
                  </div>
                </div>
                <svg
                  ref={svgRef}
                  data-testid="legal-signature-pad"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  viewBox="0 0 420 120"
                  className="w-full h-28 rounded-[var(--r-ctl,12px)] border border-dashed border-[var(--atr-divider)] bg-[var(--panel)] touch-none cursor-crosshair"
                >
                  {paths.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill="none"
                      stroke="#065f46"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  ))}
                </svg>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-[var(--atr-divider)] space-y-4">
              <label className="block border border-dashed border-[var(--atr-divider)] rounded-[var(--r-ctl,12px)] p-6 text-center cursor-pointer hover:border-[var(--pri)] bg-[var(--panel)] transition-colors">
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt"
                  onChange={handlePickFile}
                  className="hidden"
                />
                <span className="inline-flex items-center justify-center shrink-0 mx-auto mb-2 text-[var(--ok-fg)]">
                  <UploadCloud size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="t-small font-medium text-[var(--ink)]">
                  {uploadFile
                    ? `${uploadFile.name} (${(uploadFile.size / 1024).toFixed(1)} Ko)`
                    : t('legal_depth_upload_drop_hint', language)}
                </div>
                <div className="t-cap text-[var(--muted)] mt-1">
                  PDF, PNG, JPEG, WEBP, DOCX, TXT · Max 15 Mo
                </div>
              </label>

              {uploadError && (
                <div className="t-cap text-red-600 dark:text-red-400 font-medium">
                  {uploadError}
                </div>
              )}

              {uploadShaPreview && (
                <div className="p-3 rounded-[var(--r-ctl,12px)] bg-[var(--panel)] border border-[var(--atr-divider)] t-cap">
                  <div className="text-[var(--muted)] mb-1">Empreinte SHA-256 calculée :</div>
                  <div className="font-mono break-all text-[var(--ok-fg)]">
                    {uploadShaPreview}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-end gap-2">
          <AtriumButton variant="secondary" type="button" onClick={onClose}>
            {t('cancel', language)}
          </AtriumButton>
          {mode === 'template' ? (
            <AtriumButton
              variant="primary"
              type="button"
              disabled={isSealing}
              onClick={handleSealTemplateDocument}
              icon={<Check size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {t('legal_depth_seal_into_vault', language)}
            </AtriumButton>
          ) : (
            <AtriumButton
              variant="primary"
              type="button"
              disabled={!uploadFile || uploading}
              onClick={handleUploadAndSeal}
              icon={<ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {t('legal_depth_upload_seal_btn', language)}
            </AtriumButton>
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
