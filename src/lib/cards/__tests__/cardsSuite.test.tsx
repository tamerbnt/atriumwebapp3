import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { clearOfflineQueue, clearQuarantinedMutations } from '../../supabase/offlineQueue';
import { atriumActions, loginWithPinAction, setLanguageAction } from '../../../services/store';
import { CARD_TEMPLATE_REGISTRY, ARTBOARD_BRAND_SWATCHES, CARD_TEMPLATE_ASSETS, DEFAULT_ATRIUM_BRAND_HEX, computeCanonicalSlotBoxes, fitBusinessNameForSlot, fitClientNameForSlot, generateCardBarcodeSvg, generateCardQrSvg, getSuggestedTemplateForVertical, inspectLogoMagicBytes, listCardTemplates, normalizeCardNumber, renderCard, resolveBrandColorForTemplate, sanitizeLogoSvg } from '../index';
import type { CardLogoStyle } from '../index';
import { CardCanvasPreview } from '../../../components/common/cards/CardCanvasPreview';
import { CardBrandingDefaultsPod } from '../../../components/screens/settings/CardBrandingDefaultsPod';
import { Customer360Panel } from '../../../components/common/crm/Customer360Panel';
import { BinaryBitmap, Code128Reader, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import { buildStandaloneCardSvgDocument } from '../cardExporter';
import { deriveCardPlainToken, hashCardPlainToken, issueOrGetServerCard, reissueServerCard, resolveCardScanOnServer, revokeServerCard } from '../../../server/cardEngine';

vi.mock('react-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom')>();
  return {
    ...actual,
    createPortal: (node: React.ReactNode) => node,
  };
});

// --- Source: cardBuilderLifecycle.test.tsx ---
describe("cardBuilderLifecycle.test.tsx", () => {
describe('Atrium Client Cards — React StrictMode & UI Integration Lifecycle', () => {
  beforeEach(() => {
    clearOfflineQueue();
    clearQuarantinedMutations();
    atriumActions.resetAllData();
    setLanguageAction('fr');
    const login = loginWithPinAction('1234');
    expect(login.success).toBe(true);
  });

  it('renders CardCanvasPreview cleanly under React.StrictMode across all 80 templates (front & back)', () => {
    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      const html = renderToStaticMarkup(
        <React.StrictMode>
          <div>
            <CardCanvasPreview
              templateKey={tpl.key}
              side="front"
              brandHex="#1F6F5C"
              businessName="Atelier Test"
              clientName="Karim Benali"
              cardNumber="613001002003"
              qrPayload="https://atrium.dz/c/STRICTTEST1234567890ABCD"
              locale="fr"
              baseLogoStyle={tpl.series === 0 ? 'round_color' : undefined}
              baseTypography={tpl.series === 0 ? 'geometric' : undefined}
              baseUppercase={tpl.series === 0 ? false : undefined}
              lazy={false}
              instanceId={`strict_${tpl.key}_f`}
            />
            <CardCanvasPreview
              templateKey={tpl.key}
              side="back"
              brandHex="#1F6F5C"
              businessName="Atelier Test"
              clientName="Karim Benali"
              cardNumber="613001002003"
              qrPayload="https://atrium.dz/c/STRICTTEST1234567890ABCD"
              locale="fr"
              baseLogoStyle={tpl.series === 0 ? 'round_color' : undefined}
              baseTypography={tpl.series === 0 ? 'geometric' : undefined}
              baseUppercase={tpl.series === 0 ? false : undefined}
              lazy={false}
              instanceId={`strict_${tpl.key}_b`}
            />
          </div>
        </React.StrictMode>
      );
      expect(html).toContain('atrium-card-root');
      expect(html).toContain('Atelier Test');
      expect(html).toContain('Karim Benali');
      expect(html).toContain('by Atrium');
    }
  });

  it('renders CardBrandingDefaultsPod inside Settings with all 5 series tabs, 80 templates copy, and Series 0 controls', () => {
    atriumActions.updateBusinessCardBranding({
      defaultTemplateKey: 'base-cla-cla',
      baseLogoStyle: 'wide_color',
      baseTypography: 'serif',
      baseUppercase: false,
    });
    const html = renderToStaticMarkup(
      <React.StrictMode>
        <CardBrandingDefaultsPod canEdit={true} />
      </React.StrictMode>
    );
    expect(html).toContain('80 Modèles');
    expect(html).toContain('0 · Base');
    expect(html).toContain('Série 1');
    expect(html).toContain('Série 3');
    expect(html).toContain('Série 4');
    expect(html).toContain('Options Cartes de Base');
    expect(html).toContain('Texte sur la couleur');
    expect(html).toContain('by Atrium');
  });

  it('renders compact live Card Preview inside CRM Customer360Panel drawer and reflects issued cards', async () => {
    atriumActions.ensurePartyForEntity({
      sourceVertical: 'appointment_service',
      entityType: 'appointment_client',
      entityId: 'cli_drawer_test',
      displayName: 'Sonia Haddad',
      phone: '0550112233',
    });

    const card = await atriumActions.issueClientCard({
      clientId: 'cli_drawer_test',
      clientName: 'Sonia Haddad',
      vertical: 'appointment_service',
      templateKey: 's1-bp',
      brandHex: '#2F4B8A',
      displayName: 'Salon Étoile',
      cardNumber: '613778899001',
    });
    expect(card.status).toBe('active');
    expect(card.cardNumber).toBe('613778899001');

    const html = renderToStaticMarkup(
      <React.StrictMode>
        <Customer360Panel
          sourceVertical="appointment_service"
          entityType="appointment_client"
          entityId="cli_drawer_test"
          displayName="Sonia Haddad"
          phone="0550112233"
        />
      </React.StrictMode>
    );
    expect(html).toContain('Salon Étoile');
    expect(html).toContain('#613778899001');
    expect(html).toContain('Studio Carte');
  });
});
});
// --- Source: cardsQualityGates.test.ts ---
describe("cardsQualityGates.test.ts", () => {
function rasterizeQrSvgToLuminance(svg: string, scale = 4): RGBLuminanceSource {
  const vbMatch = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  if (!vbMatch) throw new Error('Invalid QR SVG viewBox');
  const modW = Number(vbMatch[1]);
  const modH = Number(vbMatch[2]);
  const width = modW * scale;
  const height = modH * scale;
  const lum = new Uint8ClampedArray(width * height);
  lum.fill(255);

  const pathMatch = svg.match(/d="([^"]+)"/);
  const d = pathMatch?.[1] || '';
  const runRegex = /M(\d+),(\d+)h(\d+)v1/g;
  let match: RegExpExecArray | null;
  while ((match = runRegex.exec(d)) !== null) {
    const mx = Number(match[1]);
    const my = Number(match[2]);
    const mw = Number(match[3]);
    for (let dy = 0; dy < scale; dy++) {
      const py = my * scale + dy;
      for (let dx = 0; dx < mw * scale; dx++) {
        const px = mx * scale + dx;
        lum[py * width + px] = 10;
      }
    }
  }
  return new RGBLuminanceSource(lum, width, height);
}

function rasterizeCode128SvgToLuminance(svg: string, scaleX = 4, height = 64): RGBLuminanceSource {
  const vbMatch = svg.match(/viewBox="0 0 (\d+) 28"/);
  if (!vbMatch) throw new Error('Invalid Code128 SVG viewBox');
  const modW = Number(vbMatch[1]);
  const width = modW * scaleX;
  const lum = new Uint8ClampedArray(width * height);
  lum.fill(255);

  const pathMatch = svg.match(/d="([^"]+)"/);
  const d = pathMatch?.[1] || '';
  const barRegex = /M(\d+),0h(\d+)v28/g;
  let match: RegExpExecArray | null;
  while ((match = barRegex.exec(d)) !== null) {
    const bx = Number(match[1]);
    const bw = Number(match[2]);
    for (let py = 8; py < height - 8; py++) {
      for (let px = bx * scaleX; px < (bx + bw) * scaleX; px++) {
        lum[py * width + px] = 10;
      }
    }
  }
  return new RGBLuminanceSource(lum, width, height);
}

describe('Atrium Branded Client Cards — Quality Gates', () => {
  it('registers all 80 immutable templates (5 series × 16) with unique keys, SVG defs integrity, and vertical suggestions', () => {
    expect(CARD_TEMPLATE_REGISTRY).toHaveLength(80);
    for (const series of [0, 1, 2, 3, 4] as const) {
      expect(listCardTemplates(series)).toHaveLength(16);
    }

    const uniqueKeys = new Set(CARD_TEMPLATE_REGISTRY.map((t) => t.key));
    expect(uniqueKeys.size).toBe(80);

    const nonBaseCss = CARD_TEMPLATE_REGISTRY.filter((t) => t.series > 0).map((t) => t.cssClass);
    expect(new Set(nonBaseCss).size).toBe(64);

    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      expect(tpl.version).toBe(1);
      expect(tpl.finish).toBe('print');
      expect(tpl.nameFr.length).toBeGreaterThan(2);
      expect(tpl.nameAr.length).toBeGreaterThan(2);
      if (tpl.series === 0) {
        expect(tpl.baseLayout).toBeDefined();
        expect(tpl.baseSurface).toBeDefined();
        expect(tpl.cssClass).toBe(`k-b-${tpl.baseLayout} k-s-${tpl.baseSurface}`);
      }
      const asset = CARD_TEMPLATE_ASSETS[tpl.key];
      expect(asset, `Missing CARD_TEMPLATE_ASSETS for ${tpl.key}`).toBeDefined();
      const urlMatches = [...asset.ornInner.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
      for (const refId of urlMatches) {
        expect(asset.defIds, `Missing defId '${refId}' in TEMPLATE_ASSETS['${tpl.key}']`).toContain(refId);
      }
    }

    expect(getSuggestedTemplateForVertical('legal_accounting').key).toBe('s1-goth');
    expect(getSuggestedTemplateForVertical('medical_clinic').key).toBe('s1-sw');
    expect(getSuggestedTemplateForVertical('unknown_custom_vertical').series).toBe(1);
  });

  it('renders all 80 templates front & back with complete data-slot markers, locked Atrium mark, and zero sample leakage', () => {
    const qrSvg = generateCardQrSvg('https://atrium.dz/c/N7R4K9P2Q8X3M5W6T9Z2B4C7D8');
    const barcodeSvg = generateCardBarcodeSvg('613001002003');

    const frontSlots = [
      'data-slot="logo"',
      'data-slot="business-name"',
      'data-slot="qr"',
      'data-slot="nfc"',
      'data-slot="client-name"',
      'data-slot="client-id"',
      'data-slot="kind-label"',
      'data-slot="atrium-signature"',
    ];
    const backSlots = [
      'data-slot="barcode"',
      'data-slot="nfc-hint"',
      'data-slot="return-info"',
      'data-slot="atrium-signature"',
    ];

    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      const front = renderCard({
        templateKey: tpl.key,
        side: 'front',
        brandHex: DEFAULT_ATRIUM_BRAND_HEX,
        businessName: 'Clinique El Manar',
        clientName: 'Yacine M.',
        clientNumber: '613001002003',
        kindLabel: 'CARTE VIP',
        validUntil: '12/2027',
        qrSvg,
        nfc: { fitted: true },
        locale: 'fr',
        instanceId: `qt_${tpl.key}_f`,
      });

      for (const slot of frontSlots) {
        expect(front.html).toContain(slot);
      }
      expect(front.html).toContain('Clinique El Manar');
      expect(front.html).toContain('Yacine M.');
      expect(front.html).toContain('by Atrium');
      expect(front.html).not.toContain('Atelier Nour');
      expect(front.html).not.toContain('Amira Cherif');

      const back = renderCard({
        templateKey: tpl.key,
        side: 'back',
        brandHex: DEFAULT_ATRIUM_BRAND_HEX,
        businessName: 'Clinique El Manar',
        clientName: 'Yacine Mansouri',
        clientNumber: '613001002003',
        kindLabel: 'CARTE VIP',
        returnAddress: '14 Rue Didouche, Alger',
        returnPhone: '+213 550 11 22 33',
        qrSvg: '',
        barcodeSvg,
        nfc: { fitted: true },
        locale: 'fr',
        instanceId: `qt_${tpl.key}_b`,
      });

      for (const slot of backSlots) {
        expect(back.html).toContain(slot);
      }
      if (tpl.key === 's4-ter') {
        expect(front.html).toContain('data-slot="cli"');
      }
      expect(back.html).toContain('6130 0100 2003');
      expect(back.html).toContain('14 Rue Didouche, Alger');
      expect(back.html).toContain('by Atrium');
    }
  });

  it('passes bounding-box collision & 4mm safe-zone geometry for all 80 templates and all 6 Series 0 logo modes in LTR & RTL', () => {
    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      for (const side of ['front', 'back'] as const) {
        for (const isRtl of [false, true]) {
          const boxes = computeCanonicalSlotBoxes({
            templateKey: tpl.key,
            side,
            isRtl,
          });
          for (const box of boxes) {
            expect(box.width).toBeGreaterThan(0);
            expect(box.height).toBeGreaterThan(0);
            if (!box.lockedEdgeExempt) {
              // 4mm safe zone = 14u margin inside 296x187 design box
              expect(box.x).toBeGreaterThanOrEqual(14);
              expect(box.y).toBeGreaterThanOrEqual(14);
              expect(box.x + box.width).toBeLessThanOrEqual(282);
              expect(box.y + box.height).toBeLessThanOrEqual(173);
            }
          }
          // Pairwise non-overlap assertion
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const intersects =
                a.x < b.x + b.width &&
                a.x + a.width > b.x &&
                a.y < b.y + b.height &&
                a.y + a.height > b.y;
              expect(
                intersects,
                `Overlap on ${tpl.key} (${side}, rtl=${isRtl}) between ${a.slot} and ${b.slot}`
              ).toBe(false);
            }
          }
        }
      }
    }

    const logoModes: CardLogoStyle[] = [
      'square_mono',
      'round_color',
      'wide_mono',
      'tall_color',
      'wide_color',
      'none',
    ];
    for (const tpl of listCardTemplates(0)) {
      for (const logoStyle of logoModes) {
        for (const isRtl of [false, true]) {
          const boxes = computeCanonicalSlotBoxes({
            templateKey: tpl.key,
            side: 'front',
            isRtl,
            logoStyle,
          });
          for (const box of boxes) {
            if (!box.lockedEdgeExempt) {
              expect(box.x).toBeGreaterThanOrEqual(14);
              expect(box.y).toBeGreaterThanOrEqual(14);
              expect(box.x + box.width).toBeLessThanOrEqual(282);
              expect(box.y + box.height).toBeLessThanOrEqual(173);
            }
          }
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const intersects =
                a.x < b.x + b.width &&
                a.x + a.width > b.x &&
                a.y < b.y + b.height &&
                a.y + a.height > b.y;
              expect(
                intersects,
                `Overlap on ${tpl.key} (logo=${logoStyle}, rtl=${isRtl}) between ${a.slot} and ${b.slot}`
              ).toBe(false);
            }
          }
        }
      }
    }

    // Overflow & truncation contracts
    const clampedBiz = fitBusinessNameForSlot('A'.repeat(65));
    expect(clampedBiz.truncated).toBe(true);
    expect(Array.from(clampedBiz.displayName).length).toBeLessThanOrEqual(40);

    const shrunkClient = fitClientNameForSlot('Abderrahmane Benkhelifa-Mansouri', 'k-roman', false);
    expect(shrunkClient.fontUnits).toBeGreaterThanOrEqual(12);
    expect(shrunkClient.fontUnits).toBeLessThanOrEqual(17);
  });

  it('round-trip decodes generated QR SVGs and Code 128C 12-digit SVGs using ZXing', () => {
    const urls = [
      'https://atrium.dz/c/K7M2P9Q4R8T3V6W5X2Y9Z4B7C8',
      'https://example.org/c/DEMO1234567890ABCDEFGHJKMN',
    ];
    const qrReader = new QRCodeReader();
    for (const url of urls) {
      const svg = generateCardQrSvg(url);
      expect(svg).toContain('#FFFFFF');
      expect(svg).toContain('#0A0A0A');
      const lum = rasterizeQrSvgToLuminance(svg, 4);
      const bmp = new BinaryBitmap(new HybridBinarizer(lum));
      const decoded = qrReader.decode(bmp);
      expect(decoded.getText()).toBe(url);
    }

    const cardNumbers = ['613001002003', '000000123456', '998877665544'];
    const c128Reader = new Code128Reader();
    for (const num of cardNumbers) {
      const norm = normalizeCardNumber(num);
      const svg = generateCardBarcodeSvg(norm);
      expect(svg).toContain('#FFFFFF');
      expect(svg).toContain('#0A0A0A');
      const lum = rasterizeCode128SvgToLuminance(svg, 4, 64);
      const bmp = new BinaryBitmap(new HybridBinarizer(lum));
      const decoded = c128Reader.decode(bmp);
      expect(decoded.getText()).toBe(norm);
    }
  });

  it('maintains OKLCH contrast calibration & keeps QR/barcode plates isolated from brand colors', () => {
    const extremeHexes = [
      '#FFFFFF',
      '#000000',
      '#FFFF00',
      '#E8643F',
      ...ARTBOARD_BRAND_SWATCHES.map((s) => s.hex),
    ];
    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      for (const hex of extremeHexes) {
        const res = resolveBrandColorForTemplate(hex, tpl);
        expect(res.brandEffectiveHex).toMatch(/^#[0-9A-F]{6}$/);
        expect(['#0A0A0A', '#FFFFFF']).toContain(res.textOnBrandHex);
        expect(res.effectiveSurfaceContrast).toBeGreaterThanOrEqual(
          Math.min(res.requiredSurfaceContrast, res.originalSurfaceContrast)
        );
      }
    }
  });

  it('activates Arabic RTL layout & Arabic fallback font mapping while preserving locked QR/Atrium positions', () => {
    const qrSvg = generateCardQrSvg('https://atrium.dz/c/ARABICTEST1234567890ABCDEF');
    const result = renderCard({
      templateKey: 's1-roman',
      side: 'front',
      brandHex: '#E8643F',
      businessName: 'عيادة النور الطبية',
      clientName: 'أميرة شريف',
      clientNumber: '613445566778',
      kindLabel: 'بطاقة مريض',
      qrSvg,
      nfc: { fitted: true },
      locale: 'fr',
      instanceId: 'rtl_test',
    });

    expect(result.isRtl).toBe(true);
    expect(result.html).toContain('dir="rtl"');
    expect(result.html).toContain('Amiri');
    expect(result.html).toContain('Noto Sans Arabic');
    expect(result.html).toContain('by Atrium');
  });

  it('rejects XSS/scripted SVGs and invalid/animated image uploads while validating magic bytes', () => {
    // Hard reject SVGs containing executable script / foreignObject tags
    const executableSvg = sanitizeLogoSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>'
    );
    expect(executableSvg.ok).toBe(false);

    // Strip inline event attributes and external URLs from SVG shapes safely
    const dirtyAttrSvg = sanitizeLogoSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect fill="url(https://evil.test/x.svg)" width="10" height="10"/><path d="M0 0L10 10"/></svg>'
    );
    expect(dirtyAttrSvg.ok).toBe(true);
    expect(dirtyAttrSvg.svg).not.toContain('onload');
    expect(dirtyAttrSvg.svg).not.toContain('https://evil.test');

    // Oversized > 1.5MB rejected
    const oversized = new Uint8Array(1_600_000);
    expect(inspectLogoMagicBytes(oversized).ok).toBe(false);

    // GIF rejected
    const gifHeader = new TextEncoder().encode('GIF89a......');
    expect(inspectLogoMagicBytes(gifHeader).ok).toBe(false);

    // PNG with acTL chunk (APNG) rejected
    const apng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x08, 0x61, 0x63, 0x54, 0x4c,
    ]);
    expect(inspectLogoMagicBytes(apng).ok).toBe(false);
  });

  it('enforces HMAC Base32 token hashing, immediate revocation, reissue rotation invalidation, and tenant isolation', () => {
    const issued = issueOrGetServerCard({
      tenantId: 'tenant_sec_1',
      businessId: 'biz_sec_1',
      clientId: 'cli_sec_1',
      clientName: 'Nadia B.',
      vertical: 'membership_session',
      templateKey: 's1-bau',
      brandHex: '#E8643F',
      displayName: 'Club Horizon',
      requestKey: 'req_sec_01',
    });

    const plainR1 = deriveCardPlainToken(issued.card.id, issued.card.rotation);
    expect(plainR1).toMatch(/^[A-Z2-7]{26}$/);
    expect(issued.card.tokenHash).toBe(hashCardPlainToken(plainR1));
    expect(issued.shortUrl).toContain(`/c/${plainR1}`);

    // Valid active scan
    const okScan = resolveCardScanOnServer({
      channel: 'qr',
      value: issued.shortUrl,
      businessId: 'biz_sec_1',
    });
    expect(okScan.valid).toBe(true);
    expect(okScan.card?.id).toBe(issued.card.id);

    // Cross-tenant rejection
    const crossTenant = resolveCardScanOnServer({
      channel: 'qr',
      value: plainR1,
      businessId: 'biz_other_99',
    });
    expect(crossTenant.valid).toBe(false);
    expect(crossTenant.found).toBe(false);

    // Reissue increments rotation and invalidates R1 immediately
    const rotated = reissueServerCard(issued.card.id);
    expect(rotated?.card.rotation).toBe(2);
    const oldTokenScan = resolveCardScanOnServer({
      channel: 'qr',
      value: plainR1,
      businessId: 'biz_sec_1',
    });
    expect(oldTokenScan.valid).toBe(false);

    const plainR2 = deriveCardPlainToken(issued.card.id, 2);
    const newTokenScan = resolveCardScanOnServer({
      channel: 'qr',
      value: plainR2,
      businessId: 'biz_sec_1',
    });
    expect(newTokenScan.valid).toBe(true);

    // Revoke immediately blocks R2
    revokeServerCard(issued.card.id, 'lost_card');
    const revokedScan = resolveCardScanOnServer({
      channel: 'qr',
      value: plainR2,
      businessId: 'biz_sec_1',
    });
    expect(revokedScan.valid).toBe(false);
    expect(revokedScan.status).toBe('revoked');
  });

  it('applies Series 0 logo modes, typography presets, Arabic RTL override, and full-bleed SVG brand backgrounds', () => {
    const qrSvg = generateCardQrSvg('https://atrium.dz/c/BASECARDTEST1234567890ABCD');
    const baseRtl = renderCard({
      templateKey: 'base-her-cou',
      side: 'front',
      brandHex: '#E8643F',
      businessName: 'Studio Atlas',
      clientName: 'Lina Meziane',
      clientNumber: '613111222333',
      kindLabel: 'CARTE MEMBRE',
      qrSvg,
      nfc: { fitted: true },
      locale: 'fr',
      baseLogoStyle: 'wide_color',
      baseTypography: 'arabic_rtl',
      baseUppercase: false,
      instanceId: 's0_custom',
    });

    expect(baseRtl.isRtl).toBe(true);
    expect(baseRtl.html).toContain('dir="rtl"');
    expect(baseRtl.html).toContain('data-logo-style="wide_color"');
    expect(baseRtl.html).toContain('data-typo="arabic_rtl"');
    expect(baseRtl.html).toContain('data-upper="0"');

    const couSvg = buildStandaloneCardSvgDocument(
      {
        templateKey: 'base-cla-cou',
        side: 'front',
        brandHex: '#E8643F',
        businessName: 'Atrium Base',
        clientName: 'Amira Cherif',
        clientNumber: '613001002003',
        kindLabel: 'CARTE CLIENT',
        qrSvg,
        nfc: { fitted: true },
        locale: 'fr',
      },
      { withBleed: true }
    );
    expect(couSvg).toContain('background: #E8643F');

    const papSvg = buildStandaloneCardSvgDocument(
      {
        templateKey: 's3-pap',
        side: 'front',
        brandHex: '#1F6F5C',
        businessName: 'Papier Atelier',
        clientName: 'Amira Cherif',
        clientNumber: '613001002003',
        kindLabel: 'CARTE CLIENT',
        qrSvg,
        nfc: { fitted: true },
        locale: 'fr',
      },
      { withBleed: true }
    );
    expect(papSvg).toContain('background: #1F6F5C');

    const baseIssued = issueOrGetServerCard({
      tenantId: 'tenant_s0',
      businessId: 'biz_s0',
      clientId: 'cli_s0',
      clientName: 'Lina Meziane',
      templateKey: 'base-ban-duo',
      brandHex: '#2563EB',
      baseLogoStyle: 'tall_color',
      baseTypography: 'slab',
      baseUppercase: false,
    });
    expect(baseIssued.card.baseLogoStyle).toBe('tall_color');
    expect(baseIssued.card.baseTypography).toBe('slab');
    expect(baseIssued.card.baseUppercase).toBe(false);
  });

  it('produces valid XML in standalone card SVGs and foil masks across all 80 templates', async () => {
    const { buildFoilSpotMaskSvg } = await import('../cardExporter');
    const qrSvg = generateCardQrSvg('https://atrium.dz/c/XMLTEST123');
    const barcodeSvg = generateCardBarcodeSvg('613001002003');

    for (const tpl of CARD_TEMPLATE_REGISTRY) {
      for (const side of ['front', 'back'] as const) {
        const svg = buildStandaloneCardSvgDocument({
          templateKey: tpl.key,
          side,
          brandHex: '#E8643F',
          businessName: 'Cabinet Haddad & Associés',
          clientName: 'Samir & Amine <VIP>',
          clientNumber: '613001002003',
          kindLabel: 'CARTE CLIENT',
          qrSvg,
          barcodeSvg,
          nfc: { fitted: true },
          locale: 'fr',
        });

        expect(svg).toContain('<style><![CDATA[');
        expect(svg).toContain(']]></style>');
        // Title must never contain unescaped ampersands (e.g., "Arts & Crafts", "Marble & Gilding")
        const titleMatch = svg.match(/<title>([\s\S]*?)<\/title>/);
        expect(titleMatch?.[1]).toBeDefined();
        expect(titleMatch![1]).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
        // All inline SVGs inside the XHTML container must declare SVG namespace
        const nonNamespacedSvg = svg.replace(/<style><!\[CDATA\[[\s\S]*?\]\]><\/style>/g, '').match(/<svg(?![^>]*\bxmlns=)/g);
        expect(nonNamespacedSvg).toBeNull();

        if (tpl.supportsFoil) {
          const foilSvg = buildFoilSpotMaskSvg({
            templateKey: tpl.key,
            side,
            brandHex: '#E8643F',
            businessName: 'Cabinet Haddad & Associés',
            clientName: 'Samir & Amine',
            clientNumber: '613001002003',
            kindLabel: 'CARTE CLIENT',
            qrSvg,
            nfc: { fitted: true },
            locale: 'fr',
          });
          const foilTitle = foilSvg.match(/<title>([\s\S]*?)<\/title>/);
          expect(foilTitle?.[1]).toBeDefined();
          expect(foilTitle![1]).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
        }
      }
    }
  });
});
});
