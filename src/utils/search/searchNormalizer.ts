// Pure multilingual normalization, phonetic/Arabizi folding, stemming, and
// regex-free match-offset highlighting utilities for Atrium Enterprise Search.

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_RE = /\u0640/g;
const COMBINING_MARKS_RE = /[\u0300-\u036f]/g;
const SEPARATORS_RE = /[-–—_/.،؛,:;+|\\()[\]{}'"`~!?@#$%^&*=<>]+/g;
const WHITESPACE_RE = /\s+/g;

const EASTERN_DIGIT_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const ARABIC_CHAR_MAP: Record<string, string> = {
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'ا',
  'ٱ': 'ا',
  'ى': 'ي',
  'ة': 'ه',
  'ؤ': 'و',
  'ئ': 'ي',
  'ک': 'ك',
  'ی': 'ي',
};

/**
 * Normalize a single character while preserving character-level mapping when possible.
 * Note: Latin NFKD can expand precomposed chars into multiple ASCII+combining code points;
 * `foldCharForMapping` folds a single UTF-16 code unit into its base ASCII/Arabic char
 * or '' if it is an ignored diacritic/tatweel/combining mark.
 */
function foldChar(ch: string): string {
  if (!ch) return '';
  if (
    (ch >= '\u064B' && ch <= '\u065F') ||
    ch === '\u0670' ||
    (ch >= '\u06D6' && ch <= '\u06ED') ||
    ch === '\u0640'
  ) {
    return '';
  }
  if (EASTERN_DIGIT_MAP[ch]) return EASTERN_DIGIT_MAP[ch];
  if (ARABIC_CHAR_MAP[ch]) return ARABIC_CHAR_MAP[ch];

  // Handle NFKD decomposition (e.g., é -> e + \u0301, œ/ligatures, full-width)
  const nfkd = ch.normalize('NFKD').replace(COMBINING_MARKS_RE, '').toLowerCase();
  return nfkd;
}

/**
 * Full search-grade text normalization across Arabic, French, English, and digits.
 * - Strips Arabic diacritics/tatweel and Latin accents
 * - Normalizes Alef (أ إ آ ٱ -> ا), Alef Maksura (ى -> ي), Taa Marbuta (ة -> ه), Hamza forms
 * - Converts Eastern Arabic/Persian digits to ASCII 0-9
 * - Collapses punctuation separators into single spaces
 */
export function normalizeSearchText(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  const raw = String(input);
  if (!raw) return '';

  const mapped = raw
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(ARABIC_TATWEEL_RE, '');

  let out = '';
  for (let i = 0; i < mapped.length; i++) {
    const ch = mapped[i];
    if (EASTERN_DIGIT_MAP[ch]) {
      out += EASTERN_DIGIT_MAP[ch];
    } else if (ARABIC_CHAR_MAP[ch]) {
      out += ARABIC_CHAR_MAP[ch];
    } else {
      out += ch;
    }
  }

  out = out
    .normalize('NFKD')
    .replace(COMBINING_MARKS_RE, '')
    .toLowerCase()
    .replace(SEPARATORS_RE, ' ')
    .replace(WHITESPACE_RE, ' ')
    .trim();

  return out;
}

/**
 * Compact alphanumeric normalization without spaces or separators.
 * Great for SKUs, barcodes, plate numbers, phone numbers, NIF/RC, dossier numbers.
 */
export function normalizeCompactCode(input: string | number | null | undefined): string {
  const norm = normalizeSearchText(input);
  if (!norm) return '';
  return norm.replace(/\s+/g, '');
}

/**
 * Strip leading Arabic definite article "ال" when token has meaningful stem length.
 */
export function stripArabicAlPrefix(token: string): string {
  if (token.length >= 4 && token.startsWith('ال')) {
    return token.slice(2);
  }
  return token;
}

/**
 * Expand common Algerian/North-African Arabizi & phonetic spelling variants for a normalized token.
 * Example: "3iyada" -> "aiyada", "7anut" -> "hanut", "fatura" -> "facture", etc.
 */
export function normalizeArabiziAndPhonetics(token: string): string[] {
  if (!token || token.length < 2) return [];
  const variants = new Set<string>();

  // Only apply numeral->Arabizi letter replacement if token mixes letters & Arabizi digits
  const hasLatinLetters = /[a-z]/.test(token);
  const hasArabiziDigits = /[235789]/.test(token);
  if (hasLatinLetters && hasArabiziDigits) {
    const latinized = token
      .replace(/3/g, 'a')
      .replace(/7/g, 'h')
      .replace(/9/g, 'q')
      .replace(/5/g, 'kh')
      .replace(/2/g, 'a')
      .replace(/8/g, 'gh');
    if (latinized !== token) variants.add(latinized);

    const aynE = token
      .replace(/3/g, 'e')
      .replace(/7/g, 'h')
      .replace(/9/g, 'k')
      .replace(/5/g, 'kh')
      .replace(/2/g, 'e')
      .replace(/8/g, 'g');
    if (aynE !== token) variants.add(aynE);
  }

  // Common Latin phonetic equivalence (ph->f, ou->u, ch->sh, qu->k, c->k)
  if (/^[a-z0-9]+$/.test(token) && token.length >= 3) {
    const phonetic = token
      .replace(/ph/g, 'f')
      .replace(/qu/g, 'k')
      .replace(/ou/g, 'u')
      .replace(/ch/g, 'sh')
      .replace(/([a-z])\1+/g, '$1');
    if (phonetic !== token) variants.add(phonetic);
  }

  return Array.from(variants);
}

/**
 * Tokenize normalized text into distinct searchable tokens, including optional
 * Arabic "ال"-stripped stems for better recall across definite/indefinite forms.
 */
export function tokenizeSearchText(
  input: string | number | null | undefined,
  options?: { includeAlStripped?: boolean; includeCompact?: boolean }
): string[] {
  const norm = normalizeSearchText(input);
  if (!norm) return [];
  const parts = norm.split(' ').filter(Boolean);
  const tokens = new Set<string>();

  for (const part of parts) {
    tokens.add(part);
    if (options?.includeAlStripped !== false) {
      const stripped = stripArabicAlPrefix(part);
      if (stripped !== part) {
        tokens.add(stripped);
      }
    }
  }

  if (options?.includeCompact && parts.length > 1) {
    tokens.add(parts.join(''));
  }

  return Array.from(tokens);
}

/**
 * Bounded Damerau-Levenshtein distance with early exit threshold.
 * Returns `maxDist + 1` immediately when distance is guaranteed to exceed `maxDist`.
 */
export function boundedDamerauLevenshtein(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (lenA === 0) return lenB <= maxDist ? lenB : maxDist + 1;
  if (lenB === 0) return lenA <= maxDist ? lenA : maxDist + 1;

  // Classic optimal string alignment (restricted Damerau-Levenshtein) bounded
  const cols = lenB + 1;
  let prev2 = new Int16Array(cols);
  let prev1 = new Int16Array(cols);
  let curr = new Int16Array(cols);

  for (let j = 0; j < cols; j++) {
    prev1[j] = j;
  }

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);

    for (let j = 1; j <= lenB; j++) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let val = prev1[j] + 1; // deletion
      const ins = curr[j - 1] + 1; // insertion
      const sub = prev1[j - 1] + cost; // substitution
      if (ins < val) val = ins;
      if (sub < val) val = sub;

      if (
        i > 1 &&
        j > 1 &&
        ca === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === cb
      ) {
        const trans = prev2[j - 2] + 1;
        if (trans < val) val = trans;
      }

      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) {
      return maxDist + 1;
    }

    const tmp = prev2;
    prev2 = prev1;
    prev1 = curr;
    curr = tmp;
  }

  return prev1[lenB] <= maxDist ? prev1[lenB] : maxDist + 1;
}

/**
 * Determine fuzzy tolerance threshold based on token length.
 * - len <= 2: 0 (no fuzzy matching — strict exact/prefix only)
 * - len 3..5: 1
 * - len >= 6: 2
 */
export function getFuzzyThreshold(tokenLength: number): number {
  if (tokenLength <= 2) return 0;
  if (tokenLength <= 5) return 1;
  return 2;
}

/**
 * Regex-free match range finder for UI highlighting.
 * Builds an index map from folded characters back to original UTF-16 indices in `displayText`
 * so highlights align cleanly even with French accents, uppercase, or Arabic diacritics.
 */
export function findHighlightRanges(
  displayText: string,
  query: string,
  extraTerms?: string[]
): Array<[number, number]> {
  if (!displayText || !query) return [];

  // Build folded text and index map: foldedPos -> { start, end } in displayText
  let folded = '';
  const origStarts: number[] = [];
  const origEnds: number[] = [];

  for (let i = 0; i < displayText.length; i++) {
    const ch = displayText[i];
    const f = foldChar(ch);
    if (!f) continue;
    for (let k = 0; k < f.length; k++) {
      const fc = f[k];
      const normalizedOut = SEPARATORS_RE.test(fc) ? ' ' : fc;
      SEPARATORS_RE.lastIndex = 0;
      folded += normalizedOut;
      origStarts.push(i);
      origEnds.push(i + 1);
    }
  }

  if (!folded) return [];

  const needles = new Set<string>();
  const qNorm = normalizeSearchText(query);
  if (qNorm.length >= 2) needles.add(qNorm);
  for (const tok of tokenizeSearchText(query, { includeAlStripped: true })) {
    if (tok.length >= 2) needles.add(tok);
  }
  if (extraTerms) {
    for (const term of extraTerms) {
      const tNorm = normalizeSearchText(term);
      if (tNorm.length >= 2) needles.add(tNorm);
    }
  }

  const rawRanges: Array<[number, number]> = [];
  for (const needle of needles) {
    let searchFrom = 0;
    let matches = 0;
    while (searchFrom < folded.length && matches < 6) {
      const idx = folded.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const startOrig = origStarts[idx];
      const endOrig = origEnds[idx + needle.length - 1];
      if (startOrig !== undefined && endOrig !== undefined && endOrig > startOrig) {
        rawRanges.push([startOrig, endOrig]);
      }
      searchFrom = idx + needle.length;
      matches++;
    }
  }

  if (rawRanges.length === 0) return [];
  rawRanges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  // Merge overlapping or adjacent ranges
  const merged: Array<[number, number]> = [rawRanges[0]];
  for (let i = 1; i < rawRanges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = rawRanges[i];
    if (curr[0] <= prev[1]) {
      if (curr[1] > prev[1]) prev[1] = curr[1];
    } else {
      merged.push(curr);
    }
  }

  return merged;
}

/**
 * Strip legacy Atrium embedded metadata prefix strings (`__atrium_agri__:...`, `__atrium_garage__:...`, etc.)
 * so raw JSON metadata blobs are never leaked into search snippets or display fields.
 */
export function sanitizeLegacyMetadataText(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (/^__atrium_[a-z0-9_]+__:/i.test(trimmed)) {
    const nlIdx = trimmed.indexOf('\n');
    if (nlIdx === -1) return '';
    return trimmed.slice(nlIdx + 1).trim();
  }
  return trimmed;
}
