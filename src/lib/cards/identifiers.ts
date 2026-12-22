import QRCode from 'qrcode';

// ============================================================================
// Bounded LRU Cache for QR & Barcode SVGs (zero unbounded memory growth)
// ============================================================================
const MAX_CACHE_ENTRIES = 256;
const qrSvgCache = new Map<string, string>();
const barcodeSvgCache = new Map<string, string>();

function setLru(cache: Map<string, string>, key: string, value: string): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

// ============================================================================
// 1. ISO/IEC 18004 QR Code SVG Generator (M ECC, #0A0A0A on #FFFFFF, 4-mod quiet)
// ============================================================================
export function generateCardQrSvg(payload: string): string {
  const safePayload = (payload || '').trim() || '-';
  const cached = qrSvgCache.get(safePayload);
  if (cached) return cached;

  const qr = QRCode.create(safePayload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const quiet = 4;
  const total = size + quiet * 2;

  // Merge contiguous horizontal runs per row for minimal SVG DOM size & fast canvas rasterization
  const pathParts: string[] = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (data[r * size + c]) {
        const start = c;
        while (c < size && data[r * size + c]) {
          c++;
        }
        const runLen = c - start;
        pathParts.push(`M${start + quiet},${r + quiet}h${runLen}v1h-${runLen}z`);
      } else {
        c++;
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="96" height="96" shape-rendering="crispEdges"><rect x="0" y="0" width="${total}" height="${total}" fill="#FFFFFF"/><path d="${pathParts.join('')}" fill="#0A0A0A"/></svg>`;
  setLru(qrSvgCache, safePayload, svg);
  return svg;
}

// ============================================================================
// 2. Strict 12-Digit Numeric Code 128 Set C Encoder (ISO/IEC 15417)
//    - 10X left & right quiet zones
//    - Pure #0A0A0A bars on #FFFFFF plate
//    - Height >= 8mm equivalent inside CR80 296x187 layout (28 design units = 8.1mm)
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
  '11010011100', '1100011101011',
];

const CODE128_START_C = 105;
const CODE128_STOP = 106;

export function normalizeCardNumber(raw?: string | null, seed?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length >= 12) {
    return digits.slice(-12);
  }
  if (digits.length > 0) {
    return digits.padStart(12, '0');
  }
  const source = seed || String(Date.now());
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = String(Math.abs(hash) % 1_000_000_000).padStart(9, '0');
  return `613${suffix}`;
}

export interface Code128CResult {
  cardNumber: string;
  svg: string;
  totalModules: number;
  quietModules: number;
  bars: Array<{ x: number; w: number }>;
}

export function encodeCode128C(rawDigits: string): Code128CResult {
  const cardNumber = normalizeCardNumber(rawDigits);
  const codes: number[] = [CODE128_START_C];
  for (let i = 0; i < 12; i += 2) {
    codes.push(Number(cardNumber.slice(i, i + 2)));
  }
  let checksum = codes[0];
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(CODE128_STOP);

  const bitString = codes.map((c) => CODE128_PATTERNS[c]).join('');
  const quietModules = 10; // ISO/IEC 15417 strict 10X quiet zone on left and right
  const totalModules = bitString.length + quietModules * 2;
  const bars: Array<{ x: number; w: number }> = [];

  let i = 0;
  while (i < bitString.length) {
    if (bitString[i] === '1') {
      let w = 0;
      while (i + w < bitString.length && bitString[i + w] === '1') {
        w++;
      }
      bars.push({ x: quietModules + i, w });
      i += w;
    } else {
      i++;
    }
  }

  const barPaths = bars.map((b) => `M${b.x},0h${b.w}v28h-${b.w}z`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} 28" width="188" height="28" preserveAspectRatio="none" shape-rendering="crispEdges"><rect x="0" y="0" width="${totalModules}" height="28" fill="#FFFFFF"/><path d="${barPaths}" fill="#0A0A0A"/></svg>`;

  return { cardNumber, svg, totalModules, quietModules, bars };
}

export function generateCardBarcodeSvg(rawDigits: string): string {
  const cardNumber = normalizeCardNumber(rawDigits);
  const cached = barcodeSvgCache.get(cardNumber);
  if (cached) return cached;
  const encoded = encodeCode128C(cardNumber);
  setLru(barcodeSvgCache, cardNumber, encoded.svg);
  return encoded.svg;
}

export function formatCardNumberSpaced(cardNumber: string): string {
  const norm = normalizeCardNumber(cardNumber);
  return `${norm.slice(0, 4)} ${norm.slice(4, 8)} ${norm.slice(8, 12)}`;
}

/**
 * Formats compact short URL `https://<domain>/c/<token>` for low-density crisp QR codes.
 */
export function buildCardShortUrl(token: string, origin?: string): string {
  const cleanToken = (token || '').trim().replace(/^\/+|\/+$/g, '');
  let base = (origin || '').trim();
  if (!base && typeof window !== 'undefined' && window.location?.origin) {
    base = window.location.origin;
  }
  if (!base || !/^https?:\/\//i.test(base)) {
    return `/c/${cleanToken}`;
  }
  return `${base.replace(/\/+$/, '')}/c/${cleanToken}`;
}
