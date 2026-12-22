import React, { useRef } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { getWebsiteStrings } from '../resources/i18n';
import type { WebsiteLanguage } from '../../types';
import { useDialogFocusTrap } from './useDialogFocusTrap';

export interface SummaryRecapRow {
  label: string;
  value: string;
}

interface ModalDialogProps {
  open: boolean;
  mode?: 'confirm' | 'cancel';
  onClose: () => void;
  title: string;
  body: string;
  businessName?: string;
  referenceCode?: string;
  summaryRows?: SummaryRecapRow[];
  lang: WebsiteLanguage;
  onUndo?: () => void;
  onRequestCancel?: () => void;
  onConfirmCancel?: () => void;
}

function buildIcsCalendarContent(
  businessName: string,
  title: string,
  summaryRows: SummaryRecapRow[],
  referenceCode?: string
): string {
  const now = new Date();
  const start = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  start.setHours(10, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const desc = summaryRows.map((r) => `${r.label}: ${r.value}`).join('\\n');
  const uid = `${referenceCode || Date.now()}@atrium.site`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Atrium//Storefront//FR',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${businessName} — ${title}`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * Dual confirmation (#m-ok) & destructive cancel (#m-del) modal matching the Interaction Library.
 */
export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  mode = 'confirm',
  onClose,
  title,
  body,
  businessName = 'Atrium',
  referenceCode,
  summaryRows = [],
  lang,
  onUndo,
  onRequestCancel,
  onConfirmCancel,
}) => {
  const s = getWebsiteStrings(lang);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(open, panelRef, onClose);

  const isCancel = mode === 'cancel';

  const handleDownloadIcs = () => {
    const ics = buildIcsCalendarContent(businessName, title, summaryRows, referenceCode);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(referenceCode || 'atrium-rdv').toLowerCase()}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rows: SummaryRecapRow[] = [...summaryRows];
  if (referenceCode && !rows.some((r) => r.value === referenceCode)) {
    rows.push({ label: s.submissionReference, value: referenceCode });
  }

  return (
    <div
      id={isCancel ? 'm-del' : 'm-ok'}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`ov ${open ? 'open' : ''}`}
      role={isCancel ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-hidden={!open}
      aria-labelledby={isCancel ? 'm-del-title' : 't-ok'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className={`md2 relative ${open ? 'open' : ''}`}>
        <button
          type="button"
          className="xb"
          aria-label={s.close}
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>

        {!isCancel && (
          <span className="inline-flex text-[var(--a)]" aria-hidden="true">
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="okc" />
          </span>
        )}

        <h3 id={isCancel ? 'm-del-title' : 't-ok'}>
          {isCancel ? title || s.cancelModalTitle : title}
        </h3>
        <p>{isCancel ? body || s.cancelModalBody : body}</p>

        {!isCancel && rows.length > 0 && (
          <div className="sm">
            {rows.map((row, idx) => (
              <React.Fragment key={`${row.label}-${idx}`}>
                <span>{row.label}</span>
                <b>{row.value}</b>
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="bt2">
          {isCancel ? (
            <>
              <button type="button" className="btn b1 gh sm" onClick={onClose}>
                {s.cancelModalKeep}
              </button>
              <button
                type="button"
                className="btn b1 dg sm"
                onClick={() => {
                  onConfirmCancel?.();
                  onClose();
                }}
              >
                {s.cancelModalConfirm}
              </button>
            </>
          ) : (
            <>
              {onUndo && (
                <button type="button" className="btn b1 gh sm" onClick={onUndo}>
                  {s.undo}
                </button>
              )}
              {onRequestCancel && (
                <button
                  type="button"
                  className="btn b1 gh sm"
                  onClick={onRequestCancel}
                >
                  {s.cancelModalConfirm}
                </button>
              )}
              <button
                type="button"
                className="btn b1 gh sm"
                onClick={handleDownloadIcs}
              >
                {s.addToCalendarLabel}
              </button>
              <button type="button" className="btn b1 sm" onClick={onClose}>
                {s.doneLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
