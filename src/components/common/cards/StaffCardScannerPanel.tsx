import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  QrCode,
  RefreshCw,
  Scan,
  Search,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AtriumButton } from '../../ui/AtriumButton';
import { KineticModalShell } from '../../ui/kinetic';
import { UniversalCameraScannerModal } from '../autoid/UniversalCameraScannerModal';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  selectCurrentClientCardsFromState,
  selectCurrentCrmPartiesFromState,
  selectCurrentMembersFromState,
  shallowEqualObjects,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { formatMoney } from '../../../utils/rules';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { authenticatedFetch, parseJsonSafe } from '../../../lib/supabase/authenticatedFetch';

export interface StaffCardScanResultPayload {
  ok: boolean;
  found: boolean;
  valid: boolean;
  status: 'valid' | 'expired' | 'unpaid' | 'suspended' | 'revoked' | 'unknown';
  statusBadge?: 'Valid' | 'Expired' | 'Unpaid' | 'Suspended';
  message?: string;
  card?: {
    id: string;
    businessId: string;
    clientId: string;
    clientName: string;
    cardNumber: string;
    kindLabel?: string;
    status: string;
    validUntil?: string | null;
    rotation?: number;
    qrShortUrl?: string;
    nfcUid?: string | null;
  };
  member?: {
    clientId: string;
    clientName: string;
    planName?: string | null;
    expiryDate?: string | null;
    balanceDzd: number;
    photoUrl?: string | null;
  };
}

export interface StaffCardScannerPanelProps {
  onCheckInRecorded?: (payload: StaffCardScanResultPayload, checkinAt: string) => void;
  compact?: boolean;
}

function inferScanChannel(raw: string): 'qr' | 'barcode' | 'nfc_uid' | 'nfc_ndef' {
  const clean = raw.trim();
  if (/\/c\/[A-Za-z0-9_-]+/i.test(clean) || /^https?:\/\//i.test(clean)) {
    return 'qr';
  }
  if (/^\d{8,14}$/.test(clean)) {
    return 'barcode';
  }
  if (/^[0-9a-f]{2}([:\-\s]?[0-9a-f]{2}){3,9}$/i.test(clean)) {
    return 'nfc_uid';
  }
  return 'qr';
}

export const StaffCardScannerPanel: React.FC<StaffCardScannerPanelProps> = ({
  onCheckInRecorded,
  compact = false,
}) => {
  const {
    language,
    currentBusiness,
    currentBranchId,
    businessConfig,
    members,
    crmParties,
    clientCards,
    activeMembershipRole,
  } = useAtriumSelector(
    (s) => ({
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranchId: s.currentBranchId,
      businessConfig: selectCurrentBusinessConfigFromState(s),
      members: selectCurrentMembersFromState(s),
      crmParties: selectCurrentCrmPartiesFromState(s),
      clientCards: selectCurrentClientCardsFromState(s),
      activeMembershipRole: s.activeMembershipRole,
    }),
    shallowEqualObjects
  );
  const scanCapabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        currentBusiness?.category || 'membership_session',
        activeMembershipRole || 'owner',
        businessConfig
      ),
    [currentBusiness?.category, activeMembershipRole, businessConfig]
  );
  const canUseCameraOrNfc = Boolean(
    scanCapabilities.channels.cameraQr || scanCapabilities.channels.webNfc
  );

  const {
    getApiAuthHeaders,
    recordClientCardEvent,
    applyRegeneratedServerCard,
  } = useAtriumActions() as ReturnType<typeof useAtriumActions> & {
    applyRegeneratedServerCard?: (card: Record<string, unknown>, shortUrl?: string) => void;
  };

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = useCallback(
    (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr),
    [isAr, isEn]
  );
  const currency = businessConfig?.currency || 'DZD';

  const [scanValue, setScanValue] = useState('');
  const [clientLookupQuery, setClientLookupQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [scanResult, setScanResult] = useState<StaffCardScanResultPayload | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [checkinNotice, setCheckinNotice] = useState<{
    kind: 'success' | 'cooldown' | 'error';
    text: string;
  } | null>(null);
  const [cooldownWaitSeconds, setCooldownWaitSeconds] = useState(0);
  const [lastScanChannel, setLastScanChannel] = useState<'qr' | 'barcode' | 'nfc_uid' | 'nfc_ndef'>('qr');
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [isRegenerateModalOpen, setIsRegenerateModalOpen] = useState(false);
  const [liveStatusAnnouncement, setLiveStatusAnnouncement] = useState('');

  useEffect(() => {
    if (cooldownWaitSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownWaitSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownWaitSeconds]);

  const manualClientMatches = useMemo(() => {
    const q = clientLookupQuery.trim().toLowerCase();
    if (q.length < 2) return [];

    const byClientId = new Map<
      string,
      {
        clientId: string;
        name: string;
        phone?: string;
        planName?: string;
        activeCardTokenOrNumber: string | null;
        cardNumber?: string;
      }
    >();

    for (const m of members) {
      const card =
        clientCards.find((c) => c.clientId === m.id && c.status === 'active') ||
        clientCards.find((c) => c.clientId === m.id);
      const tokenCandidate = card?.qrShortUrl || card?.cardNumber || m.qrToken || m.cardId || null;
      byClientId.set(m.id, {
        clientId: m.id,
        name: m.fullName,
        phone: m.phoneNumber,
        planName: m.membershipPlanName,
        activeCardTokenOrNumber: tokenCandidate,
        cardNumber: card?.cardNumber || m.cardNumber || m.cardId,
      });
    }

    for (const p of crmParties) {
      if (byClientId.has(p.id)) continue;
      const card =
        clientCards.find((c) => c.clientId === p.id && c.status === 'active') ||
        clientCards.find((c) => c.clientId === p.id);
      const name = p.displayName || '';
      if (!name) continue;
      byClientId.set(p.id, {
        clientId: p.id,
        name,
        phone: p.phoneE164 || p.phoneRaw,
        planName: p.rfmTier || undefined,
        activeCardTokenOrNumber: card?.qrShortUrl || card?.cardNumber || p.cardToken || null,
        cardNumber: card?.cardNumber,
      });
    }

    for (const c of clientCards) {
      if (byClientId.has(c.clientId)) continue;
      byClientId.set(c.clientId, {
        clientId: c.clientId,
        name: c.clientName,
        planName: c.kindLabel,
        activeCardTokenOrNumber: c.qrShortUrl || c.cardNumber || null,
        cardNumber: c.cardNumber,
      });
    }

    return Array.from(byClientId.values())
      .filter(
        (entry) =>
          entry.name.toLowerCase().includes(q) ||
          (entry.phone && entry.phone.toLowerCase().includes(q)) ||
          (entry.cardNumber && entry.cardNumber.toLowerCase().includes(q)) ||
          entry.clientId.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [clientLookupQuery, members, crmParties, clientCards]);

  const performServerScan = useCallback(
    async (rawInput: string, forcedChannel?: 'qr' | 'barcode' | 'nfc_uid' | 'nfc_ndef') => {
      const value = rawInput.trim();
      if (!value || !currentBusiness?.id) return;
      const channel = forcedChannel || inferScanChannel(value);

      setIsScanning(true);
      setScanError(null);
      setCheckinNotice(null);
      setCooldownWaitSeconds(0);
      setLastScanChannel(channel);

      try {
        const headers = await getApiAuthHeaders();
        const res = await authenticatedFetch('/api/cards/scan', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify({
            businessId: currentBusiness?.id || '',
            branchId: currentBranchId || undefined,
            value,
            channel,
          }),
        });

        const json = (await parseJsonSafe<StaffCardScanResultPayload>(res)).data;
        if (!res.ok || !json || !json.found) {
          const msg =
            json?.message ||
            L(
              'Card no longer valid or not found for this business.',
              'Carte invalide, révoquée ou introuvable pour cet établissement.',
              'البطاقة لم تعد صالحة أو غير موجودة لهذا النشاط.'
            );
          setScanResult({
            ok: false,
            found: false,
            valid: false,
            status: 'unknown',
            message: msg,
          });
          setScanError(msg);
          setLiveStatusAnnouncement(msg);
          return;
        }

        setScanResult(json);
        setScanError(null);
        setLiveStatusAnnouncement(
          `${json.member?.clientName || json.card?.clientName || ''} · ${json.statusBadge || json.status}`
        );
      } catch {
        const msg = L(
          'Unable to reach verification server. Check connection and try again.',
          'Impossible de joindre le serveur de vérification. Réessayez.',
          'تعذر الاتصال بخادم التحقق. تحقق من الاتصال وحاول مجدداً.'
        );
        setScanError(msg);
        setLiveStatusAnnouncement(msg);
      } finally {
        setIsScanning(false);
      }
    },
    [currentBusiness?.id, currentBranchId, getApiAuthHeaders, L]
  );

  const handleSubmitScanForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanValue.trim()) return;
    void performServerScan(scanValue);
  };

  const handleConfirmCheckIn = async () => {
    if (!scanResult?.card?.id || isCheckingIn) return;
    setIsCheckingIn(true);
    setCheckinNotice(null);
    try {
      const headers = await getApiAuthHeaders();
      const res = await fetch(
        `/api/cards/${encodeURIComponent(scanResult.card.id)}/checkin`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: JSON.stringify({
            branchId: currentBranchId || undefined,
            scanChannel: lastScanChannel,
          }),
        }
      );

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        allowed?: boolean;
        blocked?: boolean;
        waitSeconds?: number;
        checkinAt?: string;
        reason?: string;
        error?: string;
      } | null;

      if (res.status === 429 || json?.blocked) {
        const wait = Math.max(1, Number(json?.waitSeconds || 60));
        setCooldownWaitSeconds(wait);
        const msg = L(
          `Already checked in recently. Please wait ${wait}s before checking in again.`,
          `Déjà pointé récemment. Patientez ${wait}s avant un nouveau passage.`,
          `تم تسجيل الدخول قبل قليل. يرجى الانتظار ${wait} ثانية قبل إعادة المسح.`
        );
        setCheckinNotice({ kind: 'cooldown', text: msg });
        setLiveStatusAnnouncement(msg);
        return;
      }

      if (!res.ok || !json?.allowed) {
        const msg =
          json?.error ||
          L('Check-in could not be recorded.', 'Le pointage n’a pas pu être enregistré.', 'تعذر تسجيل الدخول.');
        setCheckinNotice({ kind: 'error', text: msg });
        setLiveStatusAnnouncement(msg);
        return;
      }

      const checkinAt = json.checkinAt || new Date().toISOString();
      const formattedTime = new Date(checkinAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const msg = L(
        `Check-in confirmed at ${formattedTime}`,
        `Entrée confirmée à ${formattedTime}`,
        `تم تأكيد الدخول في ${formattedTime}`
      );
      setCheckinNotice({ kind: 'success', text: msg });
      setLiveStatusAnnouncement(msg);
      recordClientCardEvent(scanResult.card.id, 'scanned_qr', {
        checkin: true,
        channel: lastScanChannel,
        checkinAt,
      });
      onCheckInRecorded?.(scanResult, checkinAt);
    } catch {
      const msg = L('Network error during check-in.', 'Erreur réseau lors du pointage.', 'خطأ في الشبكة أثناء التسجيل.');
      setCheckinNotice({ kind: 'error', text: msg });
      setLiveStatusAnnouncement(msg);
    } finally {
      setIsCheckingIn(false);
    }
  };

  const handleConfirmRegenerate = async () => {
    if (!scanResult?.card?.id || isRegenerating) return;
    setIsRegenerating(true);
    try {
      const headers = await getApiAuthHeaders();
      const res = await fetch(
        `/api/cards/${encodeURIComponent(scanResult.card.id)}/regenerate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
        }
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        card?: Record<string, unknown>;
        shortUrl?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok || !json.card) {
        const msg =
          json?.error ||
          L('Unable to regenerate card.', 'Impossible de régénérer la carte.', 'تعذر إعادة إصدار البطاقة.');
        setCheckinNotice({ kind: 'error', text: msg });
        setIsRegenerateModalOpen(false);
        return;
      }

      applyRegeneratedServerCard?.(json.card, json.shortUrl);
      const nextUrl = json.shortUrl || (typeof json.card.qrShortUrl === 'string' ? json.card.qrShortUrl : '');
      const nextRotation = typeof json.card.rotation === 'number' ? json.card.rotation : undefined;

      setScanResult((prev) =>
        prev
          ? {
              ...prev,
              valid: true,
              status: 'valid',
              statusBadge: 'Valid',
              card: prev.card
                ? {
                    ...prev.card,
                    status: 'active',
                    rotation: nextRotation ?? prev.card.rotation,
                    qrShortUrl: nextUrl || prev.card.qrShortUrl,
                  }
                : prev.card,
            }
          : null
      );
      if (nextUrl) {
        setScanValue(nextUrl);
      }
      setIsRegenerateModalOpen(false);
      const msg = L(
        'Card regenerated. Previous QR code and link are now invalid.',
        'Carte régénérée. L’ancien QR code et l’ancien lien sont désormais invalides.',
        'تمت إعادة إصدار البطاقة وإبطال الرمز والرابط السابقين فوراً.'
      );
      setCheckinNotice({ kind: 'success', text: msg });
      setLiveStatusAnnouncement(msg);
    } finally {
      setIsRegenerating(false);
    }
  };

  const statusMeta = useMemo(() => {
    if (!scanResult) return null;
    if (scanResult.status === 'valid' || scanResult.statusBadge === 'Valid') {
      return {
        label: L('Valid', 'Valide', 'صالحة'),
        icon: <CheckCircle2 size={16} aria-hidden="true" />,
        className: 'bg-[var(--ok-bg)] text-[var(--ok-fg)] border border-[var(--line)]',
      };
    }
    if (scanResult.status === 'expired' || scanResult.statusBadge === 'Expired') {
      return {
        label: L('Expired', 'Expirée', 'منتهية'),
        icon: <Clock size={16} aria-hidden="true" />,
        className: 'bg-[var(--warn-bg)] text-[var(--warn-fg)] border border-[var(--line)]',
      };
    }
    if (scanResult.status === 'unpaid' || scanResult.statusBadge === 'Unpaid') {
      return {
        label: L('Unpaid', 'Impayée', 'غير مدفوعة'),
        icon: <AlertTriangle size={16} aria-hidden="true" />,
        className: 'bg-[var(--warn-bg)] text-[var(--warn-fg)] border border-[var(--line)]',
      };
    }
    if (scanResult.status === 'suspended' || scanResult.statusBadge === 'Suspended') {
      return {
        label: L('Suspended', 'Suspendue', 'معلّقة'),
        icon: <Ban size={16} aria-hidden="true" />,
        className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-[var(--line)]',
      };
    }
    return {
      label: L('Card no longer valid', 'Carte invalide', 'البطاقة غير صالحة'),
      icon: <XCircle size={16} aria-hidden="true" />,
      className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-[var(--line)]',
    };
  }, [scanResult, L]);

  const memberName = scanResult?.member?.clientName || scanResult?.card?.clientName || '';
  const memberInitials = memberName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'AT';

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      data-testid="staff-card-scanner-panel"
      className={`rounded-2xl border border-[var(--line)] bg-[var(--card)] ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--atr-divider)]">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck size={20} className="text-[var(--pri)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="t-small font-semibold text-[var(--ink)] truncate">
              {L(
                'Staff Card Verification & Check-In',
                'Vérification Carte & Pointage Staff',
                'التحقق من البطاقة وتسجيل الدخول'
              )}
            </h3>
            <p className="t-cap text-[var(--muted)]">
              {L(
                'Scan /c/ link, card token, NFC tap, or look up a client manually',
                'Scannez le lien /c/, jeton, NFC ou recherchez un client',
                'امسح رابط البطاقة أو الرمز أو NFC أو ابحث عن العميل يدوياً'
              )}
            </p>
          </div>
        </div>
        {canUseCameraOrNfc && (
          <AtriumButton
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-[44px]"
            onClick={() => setIsCameraModalOpen(true)}
            icon={<QrCode size={16} aria-hidden="true" />}
          >
            {L('Camera / NFC', 'Caméra / NFC', 'الكاميرا / NFC')}
          </AtriumButton>
        )}
      </div>

      <div aria-live="polite" className="sr-only">
        {liveStatusAnnouncement}
      </div>

      {/* Token / URL Scan Form */}
      <form onSubmit={handleSubmitScanForm} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
        <label className="sr-only" htmlFor="staff-card-scan-input">
          {L('Card URL or token', 'Lien /c/ ou jeton carte', 'رابط أو رمز البطاقة')}
        </label>
        <input
          id="staff-card-scan-input"
          data-testid="staff-scanner-token-input"
          type="text"
          dir="ltr"
          value={scanValue}
          onChange={(e) => setScanValue(e.target.value)}
          placeholder="https://atrium.dz/c/... or 6130..."
          className="min-h-[44px] px-3.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
        />
        <AtriumButton
          type="submit"
          variant="primary"
          size="sm"
          disabled={isScanning || !scanValue.trim()}
          className="min-h-[44px] px-4"
          icon={<Scan size={16} aria-hidden="true" />}
        >
          {isScanning
            ? L('Checking...', 'Vérification...', 'جارٍ التحقق...')
            : L('Verify card', 'Vérifier carte', 'تحقق من البطاقة')}
        </AtriumButton>
      </form>

      {/* Manual Client Lookup Fallback */}
      <div className="space-y-2 pt-2 border-t border-[var(--atr-divider)]">
        <label
          htmlFor="staff-scanner-client-lookup"
          className="block t-cap font-semibold text-[var(--muted)]"
        >
          {L(
            'Manual client lookup fallback',
            'Recherche manuelle client (secours)',
            'بحث يدوي عن العميل (بديل)'
          )}
        </label>
        <div className="relative">
          <Search
            size={16}
            aria-hidden="true"
            className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--muted)] pointer-events-none"
          />
          <input
            id="staff-scanner-client-lookup"
            data-testid="staff-scanner-client-lookup"
            type="search"
            value={clientLookupQuery}
            onChange={(e) => setClientLookupQuery(e.target.value)}
            placeholder={L(
              'Search by name, phone, or card number...',
              'Nom, téléphone ou n° de carte...',
              'ابحث بالاسم أو الهاتف أو رقم البطاقة...'
            )}
            className="w-full min-h-[44px] ps-9 pe-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
          />
        </div>

        {manualClientMatches.length > 0 && (
          <div
            data-testid="staff-scanner-lookup-results"
            className="rounded-xl border border-[var(--line)] bg-[var(--panel)] divide-y divide-[var(--atr-divider)] overflow-hidden"
          >
            {manualClientMatches.map((entry) => (
              <button
                key={entry.clientId}
                type="button"
                disabled={!entry.activeCardTokenOrNumber}
                onClick={() => {
                  if (!entry.activeCardTokenOrNumber) return;
                  setScanValue(entry.activeCardTokenOrNumber);
                  setClientLookupQuery('');
                  void performServerScan(entry.activeCardTokenOrNumber);
                }}
                className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-start hover:bg-[var(--hover)] disabled:opacity-60 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)] truncate">{entry.name}</div>
                  <div className="t-cap text-[var(--muted)] truncate">
                    {entry.phone || entry.clientId}
                    {entry.planName ? ` · ${entry.planName}` : ''}
                  </div>
                </div>
                <span className="t-cap font-mono text-[var(--muted)] shrink-0">
                  {entry.activeCardTokenOrNumber
                    ? `#${entry.cardNumber || 'CARD'}`
                    : L('No card issued', 'Aucune carte', 'بدون بطاقة')}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Invalid / Not Found Result */}
      {scanError && (!scanResult || !scanResult.found) && (
        <div
          role="alert"
          data-testid="staff-scanner-invalid-result"
          className="p-3.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <XCircle size={20} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <div className="t-small font-semibold text-[var(--ink)]">
                {L('Card no longer valid', 'Carte invalide', 'البطاقة لم تعد صالحة')}
              </div>
              <p className="t-cap text-[var(--muted)]">{scanError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setScanError(null);
              setScanResult(null);
            }}
            aria-label={L('Dismiss', 'Fermer', 'إغلاق')}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Found Card Verification Details */}
      {scanResult?.found && scanResult.card && (
        <div
          data-testid="staff-scanner-result-card"
          className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {scanResult.member?.photoUrl ? (
                <img
                  src={scanResult.member.photoUrl}
                  alt={memberName}
                  className="w-12 h-12 rounded-full object-cover border border-[var(--line)] shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[var(--chip)] text-[var(--ink)] font-semibold flex items-center justify-center shrink-0">
                  {memberInitials}
                </div>
              )}
              <div className="min-w-0">
                <h4 className="t-small font-semibold text-[var(--ink)] truncate">{memberName}</h4>
                <div className="t-cap font-mono text-[var(--muted)] tabular-nums">
                  #{scanResult.card.cardNumber}
                  {scanResult.card.rotation ? ` · R${scanResult.card.rotation}` : ''}
                </div>
              </div>
            </div>

            {statusMeta && (
              <span
                data-testid="staff-scanner-status-badge"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full t-cap font-semibold ${statusMeta.className}`}
              >
                {statusMeta.icon}
                <span>{statusMeta.label}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--atr-divider)]">
            <div>
              <div className="t-cap text-[var(--muted)]">{L('Plan', 'Forfait', 'الباقة')}</div>
              <div className="t-small font-semibold text-[var(--ink)] truncate">
                {scanResult.member?.planName || scanResult.card.kindLabel || '—'}
              </div>
            </div>
            <div>
              <div className="t-cap text-[var(--muted)]">{L('Expiry date', 'Expiration', 'تاريخ الانتهاء')}</div>
              <div className="t-small font-semibold text-[var(--ink)] tabular-nums">
                {scanResult.member?.expiryDate || scanResult.card.validUntil || L('No expiry', 'Sans fin', 'غير محدد')}
              </div>
            </div>
            <div>
              <div className="t-cap text-[var(--muted)]">{L('Balance', 'Solde', 'الرصيد')}</div>
              <div className="t-small font-semibold text-[var(--ink)] tabular-nums">
                {formatMoney(scanResult.member?.balanceDzd ?? 0, currency)}
              </div>
            </div>
          </div>

          {checkinNotice && (
            <div
              role="status"
              aria-live="polite"
              data-testid={
                checkinNotice.kind === 'cooldown'
                  ? 'staff-scanner-cooldown-banner'
                  : 'staff-scanner-checkin-notice'
              }
              className={`p-3 rounded-xl border flex items-center gap-2 t-small font-medium ${
                checkinNotice.kind === 'success'
                  ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)] border-[var(--line)]'
                  : checkinNotice.kind === 'cooldown'
                  ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)] border-[var(--line)]'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-[var(--line)]'
              }`}
            >
              {checkinNotice.kind === 'success' ? (
                <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
              ) : (
                <Clock size={18} className="shrink-0" aria-hidden="true" />
              )}
              <span className="tabular-nums">
                {checkinNotice.kind === 'cooldown' && cooldownWaitSeconds > 0
                  ? L(
                      `Already checked in recently. Wait ${cooldownWaitSeconds}s before scanning again.`,
                      `Déjà pointé récemment. Attendez ${cooldownWaitSeconds}s avant de re-scanner.`,
                      `تم التسجيل قبل قليل. انتظر ${cooldownWaitSeconds} ثانية قبل إعادة المسح.`
                    )
                  : checkinNotice.text}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              data-testid="staff-scanner-confirm-checkin-btn"
              disabled={isCheckingIn || cooldownWaitSeconds > 0}
              className="min-h-[44px] px-4"
              onClick={() => void handleConfirmCheckIn()}
              icon={<UserCheck size={16} aria-hidden="true" />}
            >
              {cooldownWaitSeconds > 0
                ? `${L('Wait', 'Attendre', 'انتظر')} ${cooldownWaitSeconds}s`
                : isCheckingIn
                ? L('Recording...', 'Enregistrement...', 'جارٍ التسجيل...')
                : L('Confirm check-in', 'Confirmer le passage', 'تأكيد الدخول')}
            </AtriumButton>

            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              data-testid="staff-scanner-regenerate-btn"
              disabled={isRegenerating}
              className="min-h-[44px] px-4"
              onClick={() => setIsRegenerateModalOpen(true)}
              icon={<RefreshCw size={16} aria-hidden="true" />}
            >
              {L('Regenerate card', 'Régénérer la carte', 'إعادة إصدار البطاقة')}
            </AtriumButton>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Card Regeneration */}
      <KineticModalShell
        isOpen={isRegenerateModalOpen}
        onClose={() => setIsRegenerateModalOpen(false)}
        maxWidthClass="max-w-md"
        zIndexClass="z-[85]"
        ariaLabel={L('Confirm card regeneration', 'Confirmer la régénération', 'تأكيد إعادة الإصدار')}
      >
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          data-testid="staff-scanner-regenerate-modal"
          data-sq="panel"
          data-sq-border="solid"
          className="bg-[var(--atr-pop)] text-[var(--ink)] p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle size={22} className="text-[var(--warn-fg)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h4 className="t-card font-semibold text-[var(--ink)]">
                {L('Regenerate client card?', 'Régénérer la carte client ?', 'إعادة إصدار بطاقة العميل؟')}
              </h4>
              <p className="t-small text-[var(--muted)]">
                {L(
                  'This immediately invalidates the previous QR code and /c/ verification link. Any printed or saved old QR code will display "Card no longer valid".',
                  'Cette action invalide immédiatement l’ancien QR code et l’ancien lien /c/. L’ancien QR affichera « Carte invalide ».',
                  'سيتم إبطال رمز QR والرابط السابقين فوراً، وسيعرض الرمز القديم رسالة «البطاقة لم تعد صالحة».'
                )}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <AtriumButton
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              onClick={() => setIsRegenerateModalOpen(false)}
            >
              {L('Cancel', 'Annuler', 'إلغاء')}
            </AtriumButton>
            <AtriumButton
              type="button"
              variant="primary"
              size="sm"
              data-testid="staff-scanner-regenerate-confirm-btn"
              disabled={isRegenerating}
              className="min-h-[44px]"
              onClick={() => void handleConfirmRegenerate()}
            >
              {isRegenerating
                ? L('Regenerating...', 'Régénération...', 'جارٍ الإصدار...')
                : L('Confirm & invalidate old QR', 'Confirmer et invalider l’ancien QR', 'تأكيد وإبطال الرمز السابق')}
            </AtriumButton>
          </div>
        </div>
      </KineticModalShell>

      {isCameraModalOpen && (
        <UniversalCameraScannerModal
          isOpen={isCameraModalOpen}
          onClose={() => setIsCameraModalOpen(false)}
          title={L('Staff Card Scanner · QR / NFC', 'Scanner Carte Staff · QR / NFC', 'ماسح البطاقات · QR / NFC')}
          onScanCaptured={(ev) => {
            const raw = ev.raw.trim();
            if (!raw) return;
            setScanValue(raw);
            const ch = ev.channel === 'web_nfc' ? 'nfc_ndef' : inferScanChannel(raw);
            void performServerScan(raw, ch);
          }}
        />
      )}
    </section>
  );
};
