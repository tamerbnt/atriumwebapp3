import React, { useState } from 'react';
import type { SiteModuleConfig } from '../../types';
import { FloatingField } from '../motion/FloatingField';
import { LoadingMorphButton } from '../motion/LoadingMorphButton';
import { getWebsiteStrings } from '../resources/i18n';
import { SectionShell } from './SectionShell';
import type { SiteRenderContext } from './types';

interface TrackerSectionProps {
  ctx: SiteRenderContext;
  module: SiteModuleConfig;
}

export const TrackerSection: React.FC<TrackerSectionProps> = ({
  ctx,
  module,
}) => {
  const s = getWebsiteStrings(ctx.lang);
  const [trackingCode, setTrackingCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done'>('idle');
  const [result, setResult] = useState<{
    searched: boolean;
    found: boolean;
    stageIndex?: number;
    statusLabel?: string;
    destination?: string;
    updatedAt?: string;
  }>({ searched: false, found: false });

  const phone4Label =
    ctx.lang === 'ar'
      ? 'آخر 4 أرقام الهاتف'
      : ctx.lang === 'en'
        ? 'Last 4 phone digits'
        : '4 derniers chiffres tél.';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = trackingCode.trim();
    if (!code || status === 'loading') return;
    setStatus('loading');
    try {
      const res = ctx.onTrackParcel
        ? await ctx.onTrackParcel(code, phoneLast4.trim() || undefined)
        : { found: false };
      setResult({ searched: true, ...res });
    } catch {
      setResult({ searched: true, found: false });
    } finally {
      setStatus('idle');
    }
  };

  const activeStage =
    result.searched && result.found && typeof result.stageIndex === 'number'
      ? result.stageIndex
      : -1;

  return (
    <SectionShell ctx={ctx} module={module}>
      <div className="k4 flex flex-col gap-6">
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap gap-3 items-center"
        >
          <div className="flex-1 min-w-[220px]">
            <FloatingField
              label={s.trackingInputLabel}
              name="trackingCode"
              value={trackingCode}
              onChange={setTrackingCode}
              required
            />
          </div>
          <div className="w-[180px] min-w-[140px]">
            <FloatingField
              label={phone4Label}
              name="phoneLast4"
              value={phoneLast4}
              onChange={(v) => setPhoneLast4(v.replace(/\D/g, '').slice(0, 4))}
            />
          </div>
          <LoadingMorphButton status={status} label={s.trackButton} />
        </form>

        <div className="atr-timeline-track" data-cols="4">
          {s.trackStatuses.map((label, idx) => {
            const reached = activeStage >= idx;
            return (
              <div
                key={label}
                data-track-stage={idx}
                className="relative z-10 flex flex-col gap-2 text-start"
              >
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center border-2 font-bold text-[13px]"
                  style={{
                    fontFamily: "'Barlow Condensed', sans-serif",
                    borderColor: reached
                      ? 'var(--a)'
                      : 'var(--mod-line, #E4DCD5)',
                    backgroundColor: reached
                      ? 'var(--a)'
                      : 'var(--mod-card-bg, #FFFFFF)',
                    color: reached
                      ? 'var(--a-fg, #FFFFFF)'
                      : 'var(--mod-muted, #4A443E)',
                  }}
                >
                  {idx + 1}
                </div>
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: reached
                      ? 'var(--a)'
                      : 'var(--mod-muted, #4A443E)',
                  }}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        {result.searched && (
          <div
            className="text-sm rounded-[10px] border p-3.5 text-start"
            style={{ borderColor: 'var(--mod-line, #E4DCD5)' }}
          >
            {result.found ? (
              <div className="space-y-1">
                <div className="font-semibold">
                  {s.trackResultStatus}:{' '}
                  <span style={{ color: 'var(--a)' }}>
                    {result.statusLabel || s.trackStatuses[Math.max(0, activeStage)]}
                  </span>
                </div>
                {result.destination && (
                  <div style={{ color: 'var(--mod-muted, #4A443E)' }}>
                    {result.destination}
                  </div>
                )}
                {result.updatedAt && (
                  <div
                    className="text-xs"
                    style={{ color: 'var(--mod-muted, #4A443E)' }}
                  >
                    {result.updatedAt}
                  </div>
                )}
              </div>
            ) : (
              <p style={{ color: 'var(--mod-muted, #4A443E)' }}>
                {s.trackNotFound}
              </p>
            )}
          </div>
        )}
      </div>
    </SectionShell>
  );
};
