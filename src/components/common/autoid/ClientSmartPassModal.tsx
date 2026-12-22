import React, { Suspense, useCallback } from 'react';
import { KineticModalShell } from '../../ui/kinetic';
import { IsoQrSvg } from './AutoIdSvg';
import type { CrmCredential, CrmCredentialType } from '../../../types/index';

const CardStudioModalBody = React.lazy(() =>
  import('../cards/CardStudioModalBody').then((m) => ({
    default: m.CardStudioModalBody,
  }))
);

export interface ClientSmartPassSubject {
  id: string;
  vertical: string;
  businessId?: string;
  branchName?: string;
  fullName: string;
  roleLabel: string;
  subtitle?: string;
  phone?: string;
  email?: string;
  codeNumber?: string;
  qrToken?: string;
  barcodeValue?: string;
  nfcUid?: string;
  validUntil?: string;
  statusLabel?: string;
}

export interface ClientSmartPassModalProps {
  isOpen: boolean;
  onClose: () => void;
  subject: ClientSmartPassSubject;
  subjects?: ClientSmartPassSubject[];
  locale: 'en' | 'fr' | 'ar';
  credentials?: CrmCredential[];
  onBindCredential?: (params: {
    type: CrmCredentialType;
    value: string;
    label?: string;
  }) => Promise<void> | void;
  onRevokeCredential?: (credentialIdOrType: string) => Promise<void> | void;
  showToast: (msg: string) => void;
}

export const ClientSmartPassModal: React.FC<ClientSmartPassModalProps> = ({
  isOpen,
  onClose,
  subject,
  subjects,
  locale,
  credentials = [],
  onBindCredential,
  onRevokeCredential,
  showToast,
}) => {
  const L = useCallback(
    (en: string, fr: string, ar: string) =>
      locale === 'ar' ? ar : locale === 'en' ? en : fr,
    [locale]
  );

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      isPrintModal={true}
      maxWidthClass="max-w-5xl print:max-w-none"
      zIndexClass="z-[75]"
      scrimClassName="bg-black/55 print:p-0 print:bg-white print:static"
      ariaLabel={L('Client Card Studio', 'Studio Carte Client', 'استوديو بطاقة العميل')}
    >
      {isOpen ? (
        <Suspense
          fallback={
            <div
              className="p-8 flex flex-col items-center justify-center gap-3 text-center bg-[var(--atr-pop)] text-[var(--ink)] rounded-2xl"
              data-qr-payload={subject.qrToken}
            >
              {subject.qrToken ? (
                <div className="p-2.5 rounded-xl bg-white border border-[var(--line)]">
                  <IsoQrSvg value={subject.qrToken} sizePx={112} className="w-28 h-28" />
                </div>
              ) : null}
              <div className="text-sm font-medium text-[var(--ink)]">
                {subject.fullName}
              </div>
              {subject.qrToken ? (
                <div className="text-[11px] font-mono text-[var(--muted)] break-all max-w-sm">
                  {subject.qrToken}
                </div>
              ) : null}
              <div className="text-xs text-[var(--muted)]">
                {L('Loading card studio...', 'Chargement du studio carte...', 'جارٍ تحميل استوديو البطاقة...')}
              </div>
            </div>
          }
        >
          <CardStudioModalBody
            subject={subject}
            subjects={subjects}
            locale={locale}
            credentials={credentials}
            onBindCredential={onBindCredential}
            onRevokeCredential={onRevokeCredential}
            showToast={showToast}
            onClose={onClose}
          />
        </Suspense>
      ) : null}
    </KineticModalShell>
  );
};
