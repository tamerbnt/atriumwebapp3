import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Download, Loader2 } from 'lucide-react';
import { LiveIconButton } from '../live/LiveIconButton';

export interface ExportIconButtonProps {
  onPress?: () => void | boolean | Promise<unknown>;
  language?: string;
  title?: string;
  'aria-label'?: string;
  id?: string;
  'data-guide-action'?: string;
  disabled?: boolean;
  size?: 40 | 'sm' | 'md' | 'lg' | number;
  className?: string;
}

export const ExportIconButton: React.FC<ExportIconButtonProps> = React.memo(({
  onPress,
  language = 'fr',
  title,
  'aria-label': ariaLabel,
  id,
  'data-guide-action': dataGuideAction,
  disabled = false,
  size = 40,
  className = '',
}) => {
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const labels = {
    idle: language === 'ar' ? 'تصدير' : language === 'fr' ? 'Exporter' : 'Export',
    busy:
      language === 'ar'
        ? 'جاري التصدير...'
        : language === 'fr'
        ? 'Exportation...'
        : 'Exporting...',
    done: language === 'ar' ? 'تم التصدير' : language === 'fr' ? 'Exporté' : 'Exported',
    error: language === 'ar' ? 'فشل التصدير' : language === 'fr' ? 'Échec' : 'Export failed',
  };

  const effectiveTitle =
    status === 'idle' ? title || ariaLabel || labels.idle : labels[status];

  const handleClick = useCallback(async () => {
    if (!onPress || disabled || status === 'busy') return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus('busy');
    try {
      const result = await onPress();
      if (!mountedRef.current) return;
      if (result === false) {
        setStatus('error');
      } else {
        setStatus('done');
      }
    } catch {
      if (!mountedRef.current) return;
      setStatus('error');
    }
    timerRef.current = setTimeout(() => {
      if (mountedRef.current) setStatus('idle');
    }, 1800);
  }, [onPress, disabled, status]);

  const icon =
    status === 'busy' ? (
      <Loader2 size={16} strokeWidth={2} aria-hidden="true" className="animate-spin" />
    ) : status === 'done' ? (
      <Check size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--ok-fg)]" />
    ) : status === 'error' ? (
      <AlertCircle size={16} strokeWidth={2} aria-hidden="true" className="text-[var(--danger-fg)]" />
    ) : (
      <Download size={16} strokeWidth={2} aria-hidden="true" />
    );

  return (
    <LiveIconButton
      id={id}
      type="button"
      data-guide-action={dataGuideAction}
      size={size}
      shape="squircle"
      tone="ghost"
      disabled={disabled || status === 'busy'}
      icon={icon}
      title={effectiveTitle}
      aria-label={effectiveTitle}
      onClick={handleClick}
      className={`shrink-0 ${className}`}
    />
  );
});

ExportIconButton.displayName = 'ExportIconButton';
