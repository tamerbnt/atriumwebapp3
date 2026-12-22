import { SupportedLanguage } from '../../../types/index';

export interface BranchLookupEntry {
  id?: string;
  name: string;
  code?: string;
}

export interface ResolvedBranchInfo {
  id: string;
  name: string;
  code: string;
}

export function buildBranchesByIdMap(
  branches?: Array<{ id: string; name: string; code?: string }> | null
): Map<string, BranchLookupEntry> {
  const map = new Map<string, BranchLookupEntry>();
  if (!Array.isArray(branches)) return map;
  for (let i = 0; i < branches.length; i++) {
    const b = branches[i];
    if (b && b.id) {
      map.set(b.id, { id: b.id, name: b.name, code: b.code });
    }
  }
  return map;
}

export function resolveRecordBranch(
  record: any,
  branchesById: ReadonlyMap<string, BranchLookupEntry> | null | undefined,
  currentBranch?: { id?: string; name?: string; code?: string } | null,
  language: SupportedLanguage | string = 'fr'
): ResolvedBranchInfo {
  const fallbackName =
    currentBranch?.name ||
    (language === 'ar' ? 'الفرع الرئيسي' : language === 'fr' ? 'Branche principale' : 'Main Branch');

  if (!record || typeof record !== 'object') {
    return {
      id: currentBranch?.id || '',
      name: fallbackName,
      code: currentBranch?.code || '',
    };
  }

  const rawId = String(
    record.branchId ||
      record.facilityId ||
      record.warehouseId ||
      record.siteId ||
      record.agencyId ||
      record.locationId ||
      record.depotId ||
      currentBranch?.id ||
      ''
  );

  const info = rawId && branchesById ? branchesById.get(rawId) : undefined;
  const directName =
    typeof record.branchName === 'string' && record.branchName.trim()
      ? record.branchName.trim()
      : typeof record.facilityName === 'string' && record.facilityName.trim()
      ? record.facilityName.trim()
      : typeof record.warehouseName === 'string' && record.warehouseName.trim()
      ? record.warehouseName.trim()
      : typeof record.branch?.name === 'string' && record.branch.name.trim()
      ? record.branch.name.trim()
      : '';

  return {
    id: rawId,
    name: info?.name || directName || fallbackName,
    code: info?.code || currentBranch?.code || '',
  };
}

const SEMICOLON_CSV_LOCALES = /^(fr|ar|de|es|it|pt|nl|ru|pl|tr|uk|ro|cs|sk|hu|el|sv|da|fi|nb|no|ca|vi|id)\b/i;

/**
 * Selects `;` for locales where desktop Excel expects semicolon-delimited CSV
 * (e.g. FR, AR, European locales) and `,` otherwise.
 * Note: Excel ignores `sep=,` when a UTF-8 BOM (\uFEFF) is present.
 */
export function resolveCsvDelimiter(): ',' | ';' {
  const docLang =
    typeof document !== 'undefined' ? String(document?.documentElement?.lang || '').trim() : '';
  const navLang =
    typeof navigator !== 'undefined' ? String(navigator.language || '').trim() : '';
  if (SEMICOLON_CSV_LOCALES.test(docLang) || SEMICOLON_CSV_LOCALES.test(navLang)) {
    return ';';
  }
  return ',';
}

/**
 * Checks whether a value is a safe phone number (e.g. "+213 770 45 67 89") or
 * plain negative number (e.g. "-1250.50") that cannot execute spreadsheet formulas.
 */
function isSafeSignedLiteral(raw: string): boolean {
  const trimmed = raw.trim();
  if (/^\+\d{1,4}[\s.\-]?(?:\d[\s.\-]?){5,15}$/.test(trimmed)) return true;
  if (/^-\d+(?:[.,]\d+)?$/.test(trimmed)) return true;
  return false;
}

export function escapeCsvCellSafe(
  val: string | number | boolean | null | undefined,
  delimiter: ',' | ';' = ','
): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const trimmedLeading = raw.replace(/^[\s\uFEFF]+/, '');
  const isFormulaRisk =
    (/^[=+\-@\t\r]/.test(trimmedLeading) || /^[\t\r]/.test(raw)) &&
    !isSafeSignedLiteral(raw);
  const neutralized = isFormulaRisk ? `'${raw}` : raw;
  const needsQuote =
    delimiter === ';'
      ? /[;"\n\r,]/.test(neutralized) || isFormulaRisk
      : /[,"\n\r;]/.test(neutralized) || isFormulaRisk;
  return needsQuote ? `"${neutralized.replace(/"/g, '""')}"` : neutralized;
}

/**
 * Leak-proof, Excel-friendly CSV download using UTF-8 BOM, locale-aware delimiter,
 * RFC-4180 CRLF line endings, and formula-injection protection.
 */
export function downloadCsvSafe(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  if (typeof document === 'undefined') return;
  const delimiter = resolveCsvDelimiter();
  const csvBody =
    '\uFEFF' +
    [
      headers.map((h) => escapeCsvCellSafe(h, delimiter)).join(delimiter),
      ...rows.map((r) => r.map((cell) => escapeCsvCellSafe(cell, delimiter)).join(delimiter)),
    ].join('\r\n');

  const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
