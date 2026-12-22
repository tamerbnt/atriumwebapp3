import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Nfc,
  ScanBarcode,
  Send,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Button } from '@/atrium/core';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import {
  getAutoIdHardwareProfile,
  isWebNfcSupported,
  saveAutoIdHardwareProfile,
  startWebNfcSession,
  type AutoIdHardwareProfile,
} from '../../../services/scanBus';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentBusinessFromState,
  shallowEqualObjects,
  showToast,
  useAtriumSelector,
} from '../../../services/store';
import { resolveCategoryCapabilities, type LabelSizeOption } from '../../../utils/categoryCapabilities';
import { getEffectiveUserRole, normalizeBusinessCategory } from '../../../utils/staffRules';
import { useIsReadOnlyAuditor, useScreenAccessMode } from '../../../hooks/useIsReadOnlyAuditor';
import { SettingsAccordionRow, useSettingsExpandGroup } from './SettingsAccordionRow';

interface AutoIdPeripheralsPodProps {
  language: 'en' | 'fr' | 'ar';
  isViewOnly?: boolean;
  focusSection?: string | null;
  onClearFocus?: () => void;
}

export const AutoIdPeripheralsPod: React.FC<AutoIdPeripheralsPodProps> = ({
  language,
  isViewOnly = false,
  focusSection = null,
  onClearFocus,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const settingsAccessMode = useScreenAccessMode('settings');
  const effectiveViewOnly =
    Boolean(isViewOnly) || isReadOnlyAuditor || settingsAccessMode !== 'full';

  const permSnapshot = useAtriumSelector(
    (s) => ({
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
      currentUser: s.currentUser,
      activePmRole: s.activePmRole,
      activeGarageRole: s.activeGarageRole,
      activeRealEstateRole: s.activeRealEstateRole,
      activeManufacturingRole: s.activeManufacturingRole,
      activeLegalRole: s.activeLegalRole,
      activeLogisticsRole: s.activeLogisticsRole,
      activeContractorRole: s.activeContractorRole,
      activeAgriRole: s.activeAgriRole,
      activeMembershipRole: s.activeMembershipRole,
      activeAppointmentRole: s.activeAppointmentRole,
      activePosRole: s.activePosRole,
      activeEducationRole: s.activeEducationRole,
      activeTradingRole: s.activeTradingRole,
      activeMedicalRole: s.activeMedicalRole,
      activeRentalRole: s.activeRentalRole,
      activeFreelanceRole: s.activeFreelanceRole,
    }),
    shallowEqualObjects
  );
  const { currentBusiness, currentBusinessConfig } = permSnapshot;
  const canonicalCat = normalizeBusinessCategory(currentBusiness?.category);
  const effectiveRole = getEffectiveUserRole(canonicalCat, permSnapshot);
  const capabilities = resolveCategoryCapabilities(canonicalCat, effectiveRole, currentBusinessConfig);
  const showUsbHid = capabilities.channels.usbHid;
  const showWebNfc = capabilities.channels.webNfc;
  const showAnyAutoIdChannel =
    showUsbHid || showWebNfc || capabilities.allowedLabelSizes.length > 0;

  const [profile, setProfile] = useState<AutoIdHardwareProfile>(() => getAutoIdHardwareProfile());
  const [lastTestRead, setLastTestRead] = useState<string>('');
  const [nfcActive, setNfcActive] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<{
    whatsapp: boolean;
    email: boolean;
  }>({ whatsapp: true, email: false });

  const { isExpanded, toggle, highlightedId } = useSettingsExpandGroup({
    defaultExpandedId: null,
    focusSection,
    onClearFocus,
    allowMultiple: true,
  });

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    let active = true;
    const bizId = profile ? undefined : undefined;
    void bizId;
    fetch('/api/crm/providers/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setGatewayStatus({
          whatsapp: true,
          email: Boolean(d.email?.configured ?? d.channels?.email?.configured),
        });
      })
      .catch((err) => {
        void err;
      });
    return () => {
      active = false;
    };
  }, []);

  const updateProfile = (patch: Partial<AutoIdHardwareProfile>) => {
    if (effectiveViewOnly) return;
    const next = saveAutoIdHardwareProfile(patch);
    setProfile(next);
  };

  const handleTestNfc = async () => {
    if (effectiveViewOnly) return;
    setNfcActive(true);
    const stop = await startWebNfcSession({
      onTagRead: ({ uid, ndefText }) => {
        setNfcActive(false);
        stop();
        const summary = `${uid}${ndefText ? ` (${ndefText})` : ''}`;
        setLastTestRead(`NFC: ${summary}`);
        showToast({
          type: 'success',
          title: L('NFC tag detected', 'Tag NFC détecté', 'تمت قراءة NFC'),
          message: summary,
        });
      },
      onError: (msg) => {
        setNfcActive(false);
        setLastTestRead(msg);
      },
    });
  };

  const configuredGatewayCount = Number(gatewayStatus.whatsapp) + Number(gatewayStatus.email);

  const labelSizeCatalog: Array<{ value: LabelSizeOption; label: string }> = [
    { value: '40x25', label: 'Thermal 40 × 25 mm' },
    { value: '50x30', label: 'Thermal 50 × 30 mm' },
    { value: '80mm', label: 'Thermal Receipt 80 mm' },
    { value: '100x150', label: 'AWB Parcel 100 × 150 mm' },
    { value: 'a4_24up', label: 'A4 Sheet (24-up)' },
    { value: 'cr80', label: 'PVC Card CR80' },
  ];
  const filteredLabelSizeOptions = labelSizeCatalog.filter((opt) =>
    capabilities.allowedLabelSizes.includes(opt.value)
  );
  const resolvedDefaultLabelSize = filteredLabelSizeOptions.some(
    (opt) => opt.value === profile.defaultLabelSize
  )
    ? profile.defaultLabelSize
    : filteredLabelSizeOptions[0]?.value || 'a4';

  const hardwareSummary = !showAnyAutoIdChannel
    ? L('Standard A4 Printing Only', 'Impression A4 standard uniquement', 'طباعة A4 القياسية فقط')
    : [
        showUsbHid && profile.hidWedgeEnabled ? 'USB HID' : null,
        showWebNfc && profile.webNfcEnabled ? 'NFC' : null,
        String(resolvedDefaultLabelSize).toUpperCase(),
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div className="flex flex-col gap-[var(--card-gap,12px)]">
      {/* Auto-ID Hardware & Peripherals */}
      <SettingsAccordionRow
        id="hardware_autoid"
        icon={<ScanBarcode size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={
          showAnyAutoIdChannel
            ? L(
                'Auto-ID Hardware & Peripherals (QR · Barcode · NFC)',
                'Périphériques Auto-ID (QR · Code-barres · NFC)',
                'أجهزة المسح والبطاقات'
              )
            : L(
                'Document Print Profile (A4 Standard)',
                'Profil d’Impression Documentaire (A4 Standard)',
                'إعدادات الطباعة القياسية (A4)'
              )
        }
        summary={hardwareSummary}
        isExpanded={isExpanded('hardware_autoid')}
        isHighlighted={highlightedId === 'hardware_autoid'}
        onToggle={toggle}
        inlineControl={
          showWebNfc ? (
            <div className="hidden sm:flex items-center gap-2">
              <Button
                type="button"
                tone="soft"
                size={32}
                leading={<Nfc size={16} strokeWidth={2} aria-hidden="true" />}
                disabled={effectiveViewOnly || !isWebNfcSupported() || nfcActive}
                onClick={() => void handleTestNfc()}
              >
                {nfcActive ? L('Listening…', 'Écoute…', 'استماع…') : L('Test NFC', 'Tester NFC', 'تجربة NFC')}
              </Button>
            </div>
          ) : undefined
        }
      >
        {!showAnyAutoIdChannel ? (
          <div className="px-3 py-3 rounded-xl bg-[var(--card)] t-small text-[var(--muted)]">
            {L(
              'This category uses official A4 document templates. Hardware barcode, NFC, and thermal label peripherals are hidden and can be enabled per workspace in Modules & Captures if needed.',
              'Cette activité utilise les documents A4 officiels. Les périphériques codes-barres, NFC et tickets sont masqués (activables dans Modules & Captures si besoin).',
              'يعتمد هذا النشاط على مستندات A4 الرسمية، وتم إخفاء أجهزة المسح والملصقات غير المستخدمة.'
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {showWebNfc && (
              <div className="flex sm:hidden items-center gap-2">
                <Button
                  type="button"
                  tone="soft"
                  size={32}
                  leading={<Nfc size={16} strokeWidth={2} aria-hidden="true" />}
                  disabled={effectiveViewOnly || !isWebNfcSupported() || nfcActive}
                  onClick={() => void handleTestNfc()}
                >
                  {nfcActive ? L('Listening…', 'Écoute…', 'استماع…') : L('Test NFC', 'Tester NFC', 'تجربة NFC')}
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {showUsbHid && (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)]">
                  <span className="t-small font-medium">{L('USB HID Wedge Scanner', 'Douchette USB HID', 'قارئ الباركود USB')}</span>
                  <LiveSwitch
                    disabled={effectiveViewOnly}
                    checked={profile.hidWedgeEnabled}
                    onCheckedChange={(v) => updateProfile({ hidWedgeEnabled: v })}
                  />
                </div>
              )}
              {(showUsbHid || showWebNfc || capabilities.channels.cameraQr) && (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)]">
                  <span className="t-small font-medium inline-flex items-center gap-1.5">
                    <Volume2 size={20} strokeWidth={1.8} aria-hidden="true" />
                    {L('Scan Beep Tone', 'Bip sonore scan', 'صوت عند المسح')}
                  </span>
                  <LiveSwitch
                    disabled={effectiveViewOnly}
                    checked={profile.audioFeedbackEnabled}
                    onCheckedChange={(v) => updateProfile({ audioFeedbackEnabled: v })}
                  />
                </div>
              )}
              {showWebNfc && (
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)]">
                  <span className="t-small font-medium">{L('Auto WebNFC Listener', 'Écoute WebNFC', 'تشغيل NFC التلقائي')}</span>
                  <LiveSwitch
                    disabled={effectiveViewOnly}
                    checked={profile.webNfcEnabled}
                    onCheckedChange={(v) => updateProfile({ webNfcEnabled: v })}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {showUsbHid && (
                <>
                  <LabelInput
                    field="hidMaxMs"
                    type="number"
                    disabled={effectiveViewOnly}
                    label={L('HID Max Keystroke (ms)', 'Délai touche HID (ms)', 'زمن المفتاح (مللي ثانية)')}
                    value={String(profile.maxInterKeyMs)}
                    onChange={(v) => updateProfile({ maxInterKeyMs: Math.max(15, Math.min(120, Number(v) || 45)) })}
                  />
                  <LabelInput
                    field="hidPrefixStrip"
                    disabled={effectiveViewOnly}
                    label={L('Prefix Strip', 'Préfixe à ignorer', 'إزالة البادئة')}
                    value={profile.stripPrefix}
                    onChange={(v) => updateProfile({ stripPrefix: v })}
                    placeholder="e.g. ]C1"
                  />
                </>
              )}
              {filteredLabelSizeOptions.length > 0 && (
                <LabelSelect
                  field="defaultLabelFormat"
                  disabled={effectiveViewOnly}
                  label={L('Default Print Format', 'Format impression', 'مقاس الطباعة الافتراضي')}
                  value={resolvedDefaultLabelSize}
                  onChange={(v) =>
                    updateProfile({ defaultLabelSize: v as AutoIdHardwareProfile['defaultLabelSize'] })
                  }
                  options={filteredLabelSizeOptions}
                />
              )}
            </div>

            {lastTestRead && (
              <div className="px-3 py-2 rounded-xl bg-[var(--card)] t-small font-mono text-[var(--ink)]">
                {lastTestRead}
              </div>
            )}
          </div>
        )}
      </SettingsAccordionRow>

      {/* CRM Messaging Channels */}
      <SettingsAccordionRow
        id="crm_gateways"
        icon={<Send size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L(
          'CRM Messaging Channels (WhatsApp · Email)',
          'Canaux d’envoi CRM (WhatsApp · Email)',
          'قنوات الإرسال (واتساب · البريد)'
        )}
        summary={`${configuredGatewayCount}/2 ${L('channels ready', 'canaux prêts', 'قنوات جاهزة')}`}
        isExpanded={isExpanded('crm_gateways')}
        isHighlighted={highlightedId === 'crm_gateways'}
        onToggle={toggle}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(
            [
              { key: 'whatsapp', label: 'Click-to-WhatsApp', ok: gatewayStatus.whatsapp },
              { key: 'email', label: 'Brevo Email (Integrations)', ok: gatewayStatus.email },
            ] as const
          ).map((ch) => (
            <div
              key={ch.key}
              className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)]"
            >
              <span className="t-small font-medium">{ch.label}</span>
              <span
                className={`inline-flex items-center gap-1 t-cap font-semibold ${
                  ch.ok ? 'text-[var(--ok-fg)]' : 'text-[var(--muted)]'
                }`}
              >
                {ch.ok ? <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" /> : <XCircle size={20} strokeWidth={1.8} aria-hidden="true" />}
                {ch.ok
                  ? L('Configured', 'Connecté', 'متصل')
                  : L('Handoff', 'Relai local', 'تحويل محلي')}
              </span>
            </div>
          ))}
        </div>
      </SettingsAccordionRow>
    </div>
  );
};

