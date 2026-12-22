import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Flashlight,
  Keyboard,
  Nfc,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/library';
import { KineticModalShell } from '../../ui/kinetic';
import { AtriumButton } from '../../ui/AtriumButton';
import { LabelInput } from '../../ui/LabelInput';
import {
  emitScanEvent,
  getAutoIdHardwareProfile,
  isWebNfcSupported,
  startWebNfcSession,
  type ScanEvent,
} from '../../../services/scanBus';
import { useTranslation } from '../../../utils/useTranslation';

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector;
}

export interface UniversalCameraScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  continuous?: boolean;
  onScanCaptured?: (event: ScanEvent) => void;
}

export const UniversalCameraScannerModal: React.FC<UniversalCameraScannerModalProps> = ({
  isOpen,
  onClose,
  title,
  continuous: continuousProp,
  onScanCaptured,
}) => {
  const { language, isRtl } = useTranslation();
  const L = useCallback(
    (en: string, fr: string, ar: string) =>
      language === 'ar' ? ar : language === 'en' ? en : fr,
    [language]
  );

  const profile = getAutoIdHardwareProfile();
  const [continuousMode, setContinuousMode] = useState(
    continuousProp ?? profile.cameraContinuousDefault
  );
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    profile.cameraPreferredDeviceId || ''
  );
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [nfcActive, setNfcActive] = useState(false);
  const [recentScans, setRecentScans] = useState<ScanEvent[]>([]);
  const [engineLabel, setEngineLabel] = useState<string>('initializing');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const zxingControlsRef = useRef<{ reset: () => void } | null>(null);
  const nfcStopRef = useRef<(() => void) | null>(null);
  const lastCaptureRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const stopAllHardware = useCallback(async () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (zxingControlsRef.current) {
      try {
        zxingControlsRef.current.reset();
      } catch (err) {
        void err;
      }
      zxingControlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (nfcStopRef.current) {
      nfcStopRef.current();
      nfcStopRef.current = null;
      setNfcActive(false);
    }
  }, []);

  const handleDetectedCode = useCallback(
    (rawValue: string, channel: ScanEvent['channel'] = 'camera') => {
      const clean = rawValue.trim();
      if (!clean) return;
      const now = Date.now();
      if (lastCaptureRef.current.code === clean && now - lastCaptureRef.current.at < 1100) {
        return;
      }
      lastCaptureRef.current = { code: clean, at: now };
      const event = emitScanEvent(clean, channel);
      if (event) {
        setRecentScans((prev) => [event, ...prev].slice(0, 8));
        onScanCaptured?.(event);
        if (!continuousMode) {
          void stopAllHardware().then(onClose);
        }
      }
    },
    [continuousMode, onClose, onScanCaptured, stopAllHardware]
  );

  useEffect(() => {
    if (!isOpen) {
      void stopAllHardware();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          L(
            'Camera API unavailable in this browser context. Use manual input, HID USB scanner, or NFC.',
            'Caméra indisponible. Utilisez la douchette USB HID, NFC ou la saisie manuelle.',
            'الكاميرا غير متوفرة. استخدم الماسح USB أو NFC أو الإدخال اليدوي.'
          )
        );
        return;
      }

      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
        const cams = allDevices.filter((d) => d.kind === 'videoinput');
        if (!cancelled) setDevices(cams);

        const constraints: MediaStreamConstraints = {
          audio: false,
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: { ideal: 'environment' } },
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        const win = window as WindowWithBarcodeDetector;
        if (typeof win.BarcodeDetector === 'function') {
          setEngineLabel('BarcodeDetector');
          const detector = new win.BarcodeDetector({
            formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'],
          });
          const tick = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const hits = await detector.detect(videoRef.current);
                if (hits.length > 0 && hits[0]?.rawValue) {
                  handleDetectedCode(hits[0].rawValue, 'camera');
                }
              }
            } catch (err) {
              void err;
            }
            if (!cancelled) {
              rafRef.current = requestAnimationFrame(() => {
                void tick();
              });
            }
          };
          rafRef.current = requestAnimationFrame(() => {
            void tick();
          });
        } else {
          setEngineLabel('ZXing');
          const reader = new BrowserMultiFormatReader();
          zxingControlsRef.current = reader;
          if (videoRef.current) {
            void reader.decodeFromVideoElementContinuously(
              videoRef.current,
              (result) => {
                if (cancelled) return;
                if (result?.getText()) {
                  handleDetectedCode(result.getText(), 'camera');
                }
              }
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : L(
                  'Unable to access camera',
                  'Impossible d’accéder à la caméra',
                  'تعذر الوصول إلى الكاميرا'
                )
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      void stopAllHardware();
    };
  }, [L, handleDetectedCode, isOpen, selectedDeviceId, stopAllHardware]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch (err) {
      void err;
    }
  };

  const handleToggleNfc = async () => {
    if (nfcActive && nfcStopRef.current) {
      nfcStopRef.current();
      nfcStopRef.current = null;
      setNfcActive(false);
      return;
    }
    const stop = await startWebNfcSession({
      onTagRead: ({ uid, ndefText }) => {
        handleDetectedCode(ndefText || uid, 'web_nfc');
      },
      onError: (msg) => setCameraError(msg),
    });
    nfcStopRef.current = stop;
    setNfcActive(true);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDetectedCode(manualInput.trim(), 'manual');
    setManualInput('');
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={() => {
        void stopAllHardware().then(onClose);
      }}
      maxWidthClass="max-w-xl"
      zIndexClass="z-[80]"
      ariaLabel={title || L('Universal Auto-ID Scanner', 'Scanner Universel Auto-ID', 'الماسح الشامل')}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-sq="panel"
        data-sq-border="solid"
        className="w-full bg-[var(--atr-pop)] text-[var(--ink)] overflow-hidden flex flex-col max-h-[90dvh]"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[var(--hero)] text-[var(--hero-t)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-on-dark)]"><QrCode size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <span className="t-small font-semibold truncate">
              {title ||
                L(
                  'Universal Scanner · QR / Barcode / NFC',
                  'Scanner Universel · QR / Code-barres / NFC',
                  'الماسح الشامل · QR / باركود / NFC'
                )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void stopAllHardware().then(onClose)}
            className="p-1.5 text-[var(--hero-m)] hover:text-[var(--hero-t)] cursor-pointer"
            aria-label={L('Close', 'Fermer', 'إغلاق')}
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="relative rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center border border-[var(--line)]">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-white/60 rounded-xl" />
            <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[11px]">
              <span className="px-2 py-0.5 rounded bg-black/70 text-white font-mono">
                {engineLabel} · USB HID Ready
              </span>
              <div className="flex items-center gap-1.5">
                {devices.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
                      const next = devices[(idx + 1) % devices.length];
                      if (next) setSelectedDeviceId(next.deviceId);
                    }}
                    className="px-2 py-1 rounded bg-black/70 text-white hover:bg-black/90 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
                    {L('Switch Cam', 'Changer Cam', 'تبديل الكاميرا')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer ${
                    torchOn ? 'bg-amber-500 text-black' : 'bg-black/70 text-white'
                  }`}
                >
                  <Flashlight size={16} strokeWidth={2} aria-hidden="true" />
                  {L('Torch', 'Flash', 'فلاش')}
                </button>
              </div>
            </div>
            {cameraError && (
              <div className="absolute inset-0 bg-stone-950/90 flex flex-col items-center justify-center p-4 text-center text-white text-xs space-y-2">
                <span className="inline-flex items-center justify-center shrink-0 text-[var(--warn-fg)]"><Camera size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                <p className="max-w-sm text-stone-200">{cameraError}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <AtriumButton
                variant={nfcActive ? 'primary' : 'secondary'}
                size="xs"
                icon={<Nfc size={16} strokeWidth={2} aria-hidden="true" />}
                disabled={!isWebNfcSupported()}
                onClick={() => void handleToggleNfc()}
              >
                {nfcActive
                  ? L('NFC Listening...', 'NFC actif...', 'NFC نشط...')
                  : L('Tap NFC Card', 'Scanner NFC', 'مسح NFC')}
              </AtriumButton>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={continuousMode}
                onChange={(e) => setContinuousMode(e.target.checked)}
              />
              {L('Batch Continuous Mode', 'Mode lot continu', 'الوضع المستمر')}
            </label>
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-end gap-2">
            <div className="flex-1">
              <LabelInput
                field="manualScanCode"
                label={L(
                  'Manual / USB Wedge Input (QR, EAN-13, Code-128, NFC UID)',
                  'Saisie manuelle ou douchette (QR, EAN-13, Code-128, UID NFC)',
                  'إدخال يدوي أو قارئ باركود / NFC'
                )}
                value={manualInput}
                onChange={setManualInput}
                placeholder="6130001234567 / ATRIUM:CLI:... / 04A1B2C3"
              />
            </div>
            <AtriumButton type="submit" variant="primary" size="sm" icon={<Keyboard size={16} strokeWidth={2} aria-hidden="true" />}>
              {L('Scan', 'Valider', 'تأكيد')}
            </AtriumButton>
          </form>

          {recentScans.length > 0 && (
            <div className="border border-[var(--line)] rounded-lg p-2.5 space-y-1.5 bg-[var(--panel)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                {L('Recent Captures', 'Derniers scans', 'أحدث عمليات المسح')}
              </div>
              {recentScans.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between text-xs gap-2 py-1 border-b border-[var(--line)] last:border-b-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" /></span>
                    <span className="font-mono truncate">{ev.raw}</span>
                  </div>
                  <span className="text-[11px] text-[var(--muted)] shrink-0">
                    {ev.lookupHit ? ev.lookupHit.label : ev.parsed.format}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
