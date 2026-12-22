import QRCode from 'qrcode';
import { authenticatedFetch, parseJsonSafe } from '../lib/supabase/authenticatedFetch';

export type AutoBarcodeFormat = 'auto' | 'ean13' | 'code128';

export interface BarcodeBar {
  x: number;
  w: number;
}

export interface EncodedBarcode {
  format: 'ean13' | 'code128';
  normalizedValue: string;
  bars: BarcodeBar[];
  totalWidth: number;
  isValidCheckDigit: boolean;
}

export interface ScaleBarcodeData {
  raw: string;
  pluCode: string;
  mode: 'weight_kg' | 'price_centimes';
  weightKg?: number;
  priceCentimes?: number;
}

export interface ParsedAutoIdToken {
  raw: string;
  format:
    | 'atrium_v1_signed'
    | 'atrium_card_short'
    | 'atrium_legacy_mem'
    | 'atrium_client'
    | 'scale_ean13'
    | 'ean13'
    | 'nfc_hex'
    | 'code128';
  tokenType?: 'client' | 'product' | 'lot' | 'parcel' | 'rx' | 'cert' | 'inv' | 'asset' | 'staff';
  businessId?: string;
  entityId?: string;
  subjectId?: string;
  issuerName?: string;
  issuedAt?: number;
  expiresAt?: number;
  signature?: string;
  vertical?: string;
  scaleData?: ScaleBarcodeData;
  sourceUrl?: string;
}

export function extractAutoIdTokenFromInput(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('/?') ||
    trimmed.startsWith('?') ||
    trimmed.startsWith('/c/')
  ) {
    try {
      const parsedUrl = new URL(trimmed, 'https://atrium.local');
      const qp = parsedUrl.searchParams.get('verify');
      if (qp && qp.trim()) {
        return qp.trim();
      }
      const shortMatch = parsedUrl.pathname.match(/\/c\/([A-Za-z0-9_-]{4,64})\/?$/);
      if (shortMatch && shortMatch[1]) {
        return shortMatch[1].trim();
      }
    } catch (err) {
      void err;
    }
  }
  return trimmed;
}

export function buildVerificationUrl(token: string, origin?: string): string {
  const cleanToken = extractAutoIdTokenFromInput(token);
  let base = (origin || '').trim();
  if (!base && typeof window !== 'undefined' && window.location?.origin) {
    base = window.location.origin;
  }
  if (!base || !/^https?:\/\//i.test(base)) {
    return `/?verify=${encodeURIComponent(cleanToken)}`;
  }
  const normalizedBase = base.replace(/\/+$/, '');
  return `${normalizedBase}/?verify=${encodeURIComponent(cleanToken)}`;
}

// ============================================================================
// 1. ISO/IEC 18004 QR Code Matrix Generator (Synchronous via `qrcode`)
// ============================================================================
export function generateIsoQrMatrix(
  payload: string,
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H' = 'M'
): boolean[][] {
  const safePayload = (payload || 'ATRIUM').trim() || 'ATRIUM';
  const qr = QRCode.create(safePayload, { errorCorrectionLevel });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const matrix: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(Boolean(data[r * size + c]));
    }
    matrix.push(row);
  }
  return matrix;
}

export async function renderQrPngDataUrl(
  payload: string,
  width = 320
): Promise<string> {
  const safePayload = (payload || 'ATRIUM').trim() || 'ATRIUM';
  return QRCode.toDataURL(safePayload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#111111', light: '#FFFFFF' },
  });
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportQrSvgMarkup(
  payload: string,
  errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H' = 'M',
  sizePx = 320
): string {
  const matrix = generateIsoQrMatrix(payload, errorCorrectionLevel);
  const dim = matrix.length;
  const quiet = 2;
  const total = dim + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#111111"/>`);
      }
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges">\n<rect width="${total}" height="${total}" fill="#FFFFFF"/>\n${rects.join('\n')}\n</svg>`;
}

// ============================================================================
// 2. GS1 EAN-13 Official Encoder + Mod-10 Check Digit + Scale 20–29 Parser
// ============================================================================
const EAN13_L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
] as const;

const EAN13_G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
] as const;

const EAN13_R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
] as const;

const EAN13_FIRST_DIGIT_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
] as const;

export function computeEan13CheckDigit(digits12: string): number {
  const clean = digits12.replace(/\D/g, '').slice(0, 12).padStart(12, '0');
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(clean[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  const clean = code.trim();
  if (!/^\d{13}$/.test(clean)) return false;
  return computeEan13CheckDigit(clean.slice(0, 12)) === Number(clean[12]);
}

export function generateAlgerianEan13(seedNumeric: string | number): string {
  const digits = String(seedNumeric).replace(/\D/g, '').slice(-9).padStart(9, '0');
  const body12 = `613${digits}`; // 613 = GS1 Algeria country prefix
  return `${body12}${computeEan13CheckDigit(body12)}`;
}

function binaryPatternToBars(bitPattern: string, startOffset = 4): { bars: BarcodeBar[]; totalWidth: number } {
  const bars: BarcodeBar[] = [];
  let i = 0;
  while (i < bitPattern.length) {
    if (bitPattern[i] === '1') {
      let w = 0;
      while (i + w < bitPattern.length && bitPattern[i + w] === '1') {
        w++;
      }
      bars.push({ x: startOffset + i, w });
      i += w;
    } else {
      i++;
    }
  }
  return { bars, totalWidth: startOffset * 2 + bitPattern.length };
}

export function encodeEan13(code: string): EncodedBarcode | null {
  const digits = code.replace(/\D/g, '');
  let full13 = '';
  let valid = true;

  if (digits.length === 12) {
    full13 = `${digits}${computeEan13CheckDigit(digits)}`;
  } else if (digits.length === 13) {
    full13 = digits;
    valid = isValidEan13(digits);
  } else {
    return null;
  }

  const firstDigit = Number(full13[0]);
  const parityPattern = EAN13_FIRST_DIGIT_PARITY[firstDigit];
  let bits = '101'; // Left guard

  for (let i = 1; i <= 6; i++) {
    const d = Number(full13[i]);
    const p = parityPattern[i - 1];
    bits += p === 'L' ? EAN13_L_CODES[d] : EAN13_G_CODES[d];
  }

  bits += '01010'; // Center guard

  for (let i = 7; i <= 12; i++) {
    const d = Number(full13[i]);
    bits += EAN13_R_CODES[d];
  }

  bits += '101'; // Right guard
  const { bars, totalWidth } = binaryPatternToBars(bits, 6);
  return {
    format: 'ean13',
    normalizedValue: full13,
    bars,
    totalWidth,
    isValidCheckDigit: valid,
  };
}

/**
 * Parses GS1 in-store variable-measure EAN-13 scale barcodes:
 * - Prefix 20..24: PP CCCCC WWWWW C -> weight in grams (WWWWW / 1000 kg)
 * - Prefix 25..29: PP CCCCC PPPPP C -> embedded price in DZD (PPPPP / 100 or whole DA depending on terminal; defaults to DZD * 100 centimes)
 */
export function parseScaleBarcode(code: string): ScaleBarcodeData | null {
  const clean = code.trim();
  if (!/^\d{13}$/.test(clean)) return null;
  const prefix = Number(clean.slice(0, 2));
  if (prefix < 20 || prefix > 29) return null;
  if (!isValidEan13(clean)) return null;

  const pluCode = clean.slice(2, 7);
  const valueDigits = Number(clean.slice(7, 12));
  if (prefix <= 24) {
    const weightKg = Number((valueDigits / 1000).toFixed(3));
    return {
      raw: clean,
      pluCode,
      mode: 'weight_kg',
      weightKg,
    };
  }
  return {
    raw: clean,
    pluCode,
    mode: 'price_centimes',
    priceCentimes: valueDigits * 100,
  };
}

// ============================================================================
// 3. Code-128 Auto (Code Set B / Code Set C) Full ISO/IEC 15417 Encoder
// ============================================================================
const CODE128_PATTERNS: readonly string[] = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011', // 106 = STOP
];

const CODE128_CODE_C = 99;
const CODE128_CODE_B = 100;
const CODE128_START_B = 104;
const CODE128_START_C = 105;
const CODE128_STOP = 106;

export function encodeCode128(input: string): EncodedBarcode {
  const sanitized = (input || '000000')
    .replace(/[^\x20-\x7E]/g, '')
    .trim() || '000000';

  const codes: number[] = [];
  let i = 0;

  const hasLeadingPairs = /^\d{4,}/.test(sanitized);
  let mode: 'B' | 'C' = hasLeadingPairs ? 'C' : 'B';
  codes.push(mode === 'C' ? CODE128_START_C : CODE128_START_B);

  while (i < sanitized.length) {
    if (mode === 'C') {
      if (i + 1 < sanitized.length && /^\d\d/.test(sanitized.slice(i, i + 2))) {
        codes.push(Number(sanitized.slice(i, i + 2)));
        i += 2;
      } else {
        codes.push(CODE128_CODE_B);
        mode = 'B';
      }
    } else {
      // Switch to Code C if >= 4 digits remain ahead
      const remainingDigitsMatch = sanitized.slice(i).match(/^\d+/);
      if (remainingDigitsMatch && remainingDigitsMatch[0].length >= 4) {
        codes.push(CODE128_CODE_C);
        mode = 'C';
      } else {
        const ch = sanitized.charCodeAt(i);
        const val = Math.max(0, Math.min(94, ch - 32));
        codes.push(val);
        i += 1;
      }
    }
  }

  let checksum = codes[0];
  for (let idx = 1; idx < codes.length; idx++) {
    checksum += codes[idx] * idx;
  }
  codes.push(checksum % 103);
  codes.push(CODE128_STOP);

  const bitPattern = codes.map((c) => CODE128_PATTERNS[c] || CODE128_PATTERNS[0]).join('');
  const { bars, totalWidth } = binaryPatternToBars(bitPattern, 8);
  return {
    format: 'code128',
    normalizedValue: sanitized,
    bars,
    totalWidth,
    isValidCheckDigit: true,
  };
}

export function encodeAutoBarcode(
  code: string,
  preferredFormat: AutoBarcodeFormat = 'auto'
): EncodedBarcode {
  const trimmed = (code || '').trim();
  if (preferredFormat === 'ean13') {
    const ean = encodeEan13(trimmed);
    if (ean) return ean;
  }
  if (preferredFormat === 'auto' && /^\d{13}$/.test(trimmed) && isValidEan13(trimmed)) {
    const ean = encodeEan13(trimmed);
    if (ean) return ean;
  }
  return encodeCode128(trimmed);
}

// ============================================================================
// 4. Token & UID Parsing + Server HMAC Signing/Verification Helpers
// ============================================================================
export function isNfcHexUid(raw: string): boolean {
  const clean = raw.trim().replace(/[:\-\s]/g, '');
  return /^[0-9a-fA-F]{8,24}$/.test(clean) && !/^\d{8,14}$/.test(clean);
}

export function normalizeUid(raw: string): string {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F:\-\s]{8,32}$/.test(trimmed) && /[a-fA-F]/.test(trimmed)) {
    return trimmed.replace(/[:\-\s]/g, '').toUpperCase();
  }
  if (trimmed.includes(':')) return trimmed;
  return trimmed;
}

export function parseAtriumToken(raw: string): ParsedAutoIdToken {
  const originalTrimmed = (raw || '').trim();
  const trimmed = extractAutoIdTokenFromInput(originalTrimmed);
  const sourceUrl = originalTrimmed !== trimmed ? originalTrimmed : undefined;
  if (trimmed.startsWith('ATR:V1:')) {
    const parts = trimmed.split(':');
    const b64 = parts[2] || '';
    const sig = parts[3] || '';
    try {
      const padded = b64.replace(/-/g, '+').replace(/_/g, '/');
      const mod = padded.length % 4;
      const norm = mod === 0 ? padded : padded + '='.repeat(4 - mod);
      const jsonStr =
        typeof atob === 'function'
          ? decodeURIComponent(escape(atob(norm)))
          : Buffer.from(norm, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonStr);
      return {
        raw: trimmed,
        format: 'atrium_v1_signed',
        tokenType: parsed.t,
        businessId: parsed.b,
        entityId: parsed.e,
        subjectId: parsed.s,
        issuerName: parsed.n,
        issuedAt: parsed.iat,
        expiresAt: parsed.exp,
        signature: sig,
        sourceUrl,
      };
    } catch {
      return { raw: trimmed, format: 'atrium_v1_signed', signature: sig, sourceUrl };
    }
  }

  if (/^[A-Z2-7]{26}$/i.test(trimmed) || (sourceUrl && /\/c\/[A-Za-z0-9_-]{4,64}/.test(sourceUrl))) {
    return {
      raw: trimmed.toUpperCase(),
      format: 'atrium_card_short',
      tokenType: 'client',
      entityId: trimmed.toUpperCase(),
      sourceUrl,
    };
  }

  if (trimmed.startsWith('ATRIUM:MEM:')) {
    const parts = trimmed.split(':');
    return {
      raw: trimmed,
      format: 'atrium_legacy_mem',
      tokenType: 'client',
      businessId: parts[2] || undefined,
      entityId: parts[3] || undefined,
      subjectId: parts[4] || undefined,
    };
  }

  if (trimmed.startsWith('ATRIUM:CLI:')) {
    const parts = trimmed.split(':');
    return {
      raw: trimmed,
      format: 'atrium_client',
      tokenType: 'client',
      vertical: parts[2] || undefined,
      entityId: parts[3] || undefined,
      businessId: parts[4] || undefined,
      sourceUrl,
    };
  }

  if (trimmed.startsWith('ATRIUM:')) {
    const parts = trimmed.split(':');
    const prefix = (parts[1] || '').toUpperCase();
    const mappedType: ParsedAutoIdToken['tokenType'] | undefined =
      prefix === 'STF' || prefix === 'STAFF'
        ? 'staff'
        : prefix === 'RX'
        ? 'rx'
        : ['CERT', 'VISITE', 'SEAL', 'DEED', 'PES', 'ONIL', 'SCF', 'EMARG', 'BUL', 'PV', 'ATT'].includes(prefix)
        ? 'cert'
        : ['OF', 'LOT', 'MFG'].includes(prefix)
        ? 'lot'
        : ['INV', 'DGP', 'RCPT', 'DEP', 'BOOK', 'CTR', 'PMO', 'ORD', 'FAC', 'REC'].includes(prefix)
        ? 'inv'
        : ['PKT', 'PARCEL', 'AWB'].includes(prefix)
        ? 'parcel'
        : ['PRD', 'PROD'].includes(prefix)
        ? 'product'
        : ['PROP', 'ANI', 'RO', 'MAT', 'BAT', 'VAULT', 'REP', 'ASSET'].includes(prefix)
        ? 'asset'
        : undefined;
    const extractedEntity =
      parts[2] && ['CERT', 'INV', 'PRD', 'PROP', 'VAULT'].includes(prefix) && parts[3]
        ? parts[2] === 'DGP' || parts[2] === 'VISITE' || parts[2] === 'ONIL' || parts[2] === 'PES' || parts[2] === 'SCF' || parts[2] === 'CAUTION'
          ? parts[3]
          : parts[2]
        : parts[2] || trimmed;

    return {
      raw: trimmed,
      format: 'code128',
      tokenType: mappedType,
      entityId: extractedEntity,
      subjectId: parts[3] || undefined,
      sourceUrl,
    };
  }

  const scale = parseScaleBarcode(trimmed);
  if (scale) {
    return {
      raw: trimmed,
      format: 'scale_ean13',
      tokenType: 'product',
      entityId: scale.pluCode,
      scaleData: scale,
      sourceUrl,
    };
  }

  if (isValidEan13(trimmed)) {
    return {
      raw: trimmed,
      format: 'ean13',
      tokenType: 'product',
      entityId: trimmed,
      sourceUrl,
    };
  }

  if (isNfcHexUid(trimmed)) {
    return {
      raw: normalizeUid(trimmed),
      format: 'nfc_hex',
      entityId: normalizeUid(trimmed),
      sourceUrl,
    };
  }

  return {
    raw: trimmed,
    format: 'code128',
    entityId: trimmed,
    sourceUrl,
  };
}

export function buildClientQrPassPayload(params: {
  vertical: string;
  clientId: string;
  businessId?: string;
  existingToken?: string;
}): string {
  if (params.existingToken && params.existingToken.trim().length > 0) {
    return params.existingToken.trim();
  }
  return `ATRIUM:CLI:${params.vertical}:${params.clientId}:${(params.businessId || 'default').slice(0, 8)}`;
}

export async function signAutoIdWithServer(params: {
  tokenType: 'client' | 'product' | 'lot' | 'parcel' | 'rx' | 'cert' | 'inv' | 'asset' | 'staff';
  businessId: string;
  entityId: string;
  subjectId?: string;
  issuerName?: string;
  ttlSeconds?: number;
  accessToken?: string;
}): Promise<{ ok: boolean; token?: string; signature?: string; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.accessToken) headers.Authorization = `Bearer ${params.accessToken}`;
    const res = await authenticatedFetch('/api/autoid/sign', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tokenType: params.tokenType,
        businessId: params.businessId,
        entityId: params.entityId,
        subjectId: params.subjectId,
        issuerName: params.issuerName,
        ttlSeconds: params.ttlSeconds,
      }),
    });
    const parsed = await parseJsonSafe<{ ok: boolean; token?: string; signature?: string; error?: string }>(res);
    return parsed.data || { ok: false, error: parsed.errorText || `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sign failed' };
  }
}

export async function verifyAutoIdWithServer(token: string): Promise<{
  ok: boolean;
  valid: boolean;
  expired: boolean;
  reason?: string;
  persistentKeyConfigured?: boolean;
  payload?: {
    v: number;
    t: NonNullable<ParsedAutoIdToken['tokenType']>;
    b: string;
    e: string;
    s?: string;
    n?: string;
    iat: number;
    exp?: number;
  } | null;
}> {
  try {
    const clean = extractAutoIdTokenFromInput(token);
    const res = await fetch('/api/autoid/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: clean }),
    });
    return await res.json();
  } catch {
    return { ok: false, valid: false, expired: false, reason: 'NETWORK_ERROR', payload: null };
  }
}

// ============================================================================
// 5. Export & Rasterization Utilities (SVG, PNG, Download Helpers)
// ============================================================================
export function exportBarcodeSvgMarkup(
  code: string,
  preferredFormat: AutoBarcodeFormat = 'auto',
  showText = true
): string {
  const encoded = encodeAutoBarcode(code, preferredFormat);
  const barHeight = 68;
  const textHeight = showText ? 22 : 0;
  const totalHeight = barHeight + textHeight + 12;
  const scaleX = 2;
  const width = encoded.totalWidth * scaleX;
  const rects = encoded.bars
    .map((b) => `<rect x="${b.x * scaleX}" y="6" width="${b.w * scaleX}" height="${barHeight}" fill="#111111"/>`)
    .join('\n');
  const label = showText
    ? `<text x="${width / 2}" y="${barHeight + 22}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="600" letter-spacing="2" fill="#111111">${escapeXml(encoded.normalizedValue)}</text>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" width="${width}" height="${totalHeight}" shape-rendering="crispEdges">\n<rect width="${width}" height="${totalHeight}" fill="#FFFFFF"/>\n${rects}\n${label}\n</svg>`;
}

export function exportCompositeCardSvgMarkup(params: {
  title: string;
  subtitle?: string;
  badgeText?: string;
  codeLabel?: string;
  metaLines?: string[];
  qrValue?: string;
  barcodeValue?: string;
  barcodeFormat?: AutoBarcodeFormat;
  footerText?: string;
}): string {
  const w = 680;
  const h = 420;
  const qrSize = 156;
  const qrMatrix = params.qrValue ? generateIsoQrMatrix(params.qrValue, 'M') : null;
  const qrRects: string[] = [];
  if (qrMatrix) {
    const dim = qrMatrix.length;
    const quiet = 2;
    const total = dim + quiet * 2;
    const cell = qrSize / total;
    const qrX = w - qrSize - 32;
    const qrY = 96;
    qrRects.push(`<rect x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="#FFFFFF" stroke="#E7E5E4" stroke-width="1" rx="8"/>`);
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        if (qrMatrix[r][c]) {
          qrRects.push(
            `<rect x="${(qrX + (c + quiet) * cell).toFixed(2)}" y="${(qrY + (r + quiet) * cell).toFixed(2)}" width="${Math.max(1, cell).toFixed(2)}" height="${Math.max(1, cell).toFixed(2)}" fill="#111111"/>`
          );
        }
      }
    }
  }

  const barcodeSvgNodes: string[] = [];
  if (params.barcodeValue) {
    const encoded = encodeAutoBarcode(params.barcodeValue, params.barcodeFormat || 'auto');
    const bx = 32;
    const by = 276;
    const bw = w - 64;
    const bh = 66;
    const sx = bw / encoded.totalWidth;
    barcodeSvgNodes.push(`<rect x="${bx}" y="${by}" width="${bw}" height="${bh + 24}" fill="#FFFFFF" stroke="#E7E5E4" stroke-width="1" rx="8"/>`);
    for (const bar of encoded.bars) {
      barcodeSvgNodes.push(
        `<rect x="${(bx + bar.x * sx).toFixed(2)}" y="${by + 8}" width="${Math.max(1, bar.w * sx).toFixed(2)}" height="${bh - 10}" fill="#111111"/>`
      );
    }
    barcodeSvgNodes.push(
      `<text x="${w / 2}" y="${by + bh + 15}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="13" font-weight="600" letter-spacing="2" fill="#111111">${escapeXml(encoded.normalizedValue)}</text>`
    );
  }

  const metaXml = (params.metaLines || [])
    .slice(0, 4)
    .map(
      (line, idx) =>
        `<text x="32" y="${124 + idx * 24}" font-family="system-ui, sans-serif" font-size="14" fill="#44403C">${escapeXml(line.slice(0, 56))}</text>`
    )
    .join('\n');

  const effectiveBadge = params.badgeText || params.codeLabel;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n<rect width="${w}" height="${h}" rx="18" fill="#FFFFFF" stroke="#D6D3D1" stroke-width="2"/>\n<text x="32" y="42" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#BF431F">${escapeXml((params.subtitle || 'ATRIUM AUTO-ID').slice(0, 64))}</text>\n<text x="32" y="74" font-family="system-ui, sans-serif" font-size="24" font-weight="700" fill="#1C1917">${escapeXml(params.title.slice(0, 44))}</text>\n${effectiveBadge ? `<text x="${w - 32}" y="42" text-anchor="end" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#096B40">${escapeXml(effectiveBadge)}</text>` : ''}\n<line x1="32" y1="88" x2="${w - 32}" y2="88" stroke="#E7E5E4" stroke-width="1"/>\n${metaXml}\n${qrRects.join('\n')}\n${barcodeSvgNodes.join('\n')}\n${params.footerText ? `<text x="32" y="${h - 16}" font-family="ui-monospace, monospace" font-size="11" fill="#78716C">${escapeXml(params.footerText.slice(0, 86))}</text>` : ''}\n</svg>`;
}

export async function renderSvgMarkupToPngBlob(svgMarkup: string, width = 1024, height = 640): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return new Blob([svgMarkup], { type: 'image/svg+xml' });
  }
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return svgBlob;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png', 1.0));
    return pngBlob || svgBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderQrPngBlob(payload: string, width = 512): Promise<Blob> {
  const dataUrl = await renderQrPngDataUrl(payload, width);
  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function renderCardOrLabelPngBlob(params: {
  title: string;
  subtitle?: string;
  badgeText?: string;
  codeLabel?: string;
  metaLines?: string[];
  qrValue?: string;
  barcodeValue?: string;
  barcodeFormat?: AutoBarcodeFormat;
  footerText?: string;
}): Promise<Blob> {
  const svg = exportCompositeCardSvgMarkup(params);
  if (typeof document === 'undefined') {
    return new Blob([svg], { type: 'image/svg+xml' });
  }
  const canvas = document.createElement('canvas');
  const w = 1020;
  const h = 630;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return renderSvgMarkupToPngBlob(svg, w, h);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = '#BF431F';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText((params.subtitle || 'ATRIUM AUTO-ID').slice(0, 62), 44, 58);

  const effectiveBadge = params.badgeText || params.codeLabel;
  if (effectiveBadge) {
    ctx.fillStyle = '#096B40';
    ctx.font = '700 18px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(effectiveBadge.slice(0, 24), w - 44, 58);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = '#1C1917';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.title.slice(0, 42), 44, 106);

  ctx.strokeStyle = '#E7E5E4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 126);
  ctx.lineTo(w - 44, 126);
  ctx.stroke();

  ctx.fillStyle = '#44403C';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  (params.metaLines || []).slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line.slice(0, 52), 44, 174 + idx * 36);
  });

  if (params.qrValue) {
    const qrDataUrl = await renderQrPngDataUrl(params.qrValue, 260);
    const qrImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = qrDataUrl;
    });
    if (qrImg) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(w - 284, 146, 240, 240);
      ctx.strokeStyle = '#E7E5E4';
      ctx.lineWidth = 2;
      ctx.strokeRect(w - 284, 146, 240, 240);
      ctx.drawImage(qrImg, w - 274, 156, 220, 220);
    }
  }

  if (params.barcodeValue) {
    const encoded = encodeAutoBarcode(params.barcodeValue, params.barcodeFormat || 'auto');
    const bx = 44;
    const by = 414;
    const bw = w - 88;
    const bh = 104;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx, by, bw, bh + 38);
    ctx.strokeStyle = '#E7E5E4';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh + 38);
    const sx = bw / encoded.totalWidth;
    ctx.fillStyle = '#111111';
    for (const bar of encoded.bars) {
      ctx.fillRect(bx + bar.x * sx, by + 12, Math.max(1, bar.w * sx), bh - 16);
    }
    ctx.font = '700 20px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(encoded.normalizedValue, w / 2, by + bh + 24);
    ctx.textAlign = 'left';
  }

  if (params.footerText) {
    ctx.fillStyle = '#78716C';
    ctx.font = '500 16px ui-monospace, monospace';
    ctx.fillText(params.footerText.slice(0, 84), 44, h - 24);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png', 1.0));
  return blob || renderSvgMarkupToPngBlob(svg, w, h);
}

export function downloadBlobFile(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const safeName = (filename || 'atrium-export').replace(/[^a-zA-Z0-9._-]+/g, '_');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

