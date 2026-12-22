/**
 * Bounded per-column compatibility fallback helpers for PostgreSQL / PostgREST schema drift.
 * Strips ONLY the specific optional column reported missing by 42703 / PGRST204,
 * preserving all other working extended columns and preventing infinite retry loops.
 */

export function isMissingColumnSchemaError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { code?: unknown; message?: unknown; error?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = String(e.message ?? e.error ?? err ?? '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    /column .* does not exist|could not find the ['"]?[a-z0-9_]+['"]? column/i.test(msg)
  );
}

/**
 * Extracts the exact column identifier reported missing by PostgREST (PGRST204)
 * or PostgreSQL (42703), returning lowercase identifier or null if unknown.
 */
export function extractMissingColumnName(err: unknown): string | null {
  if (!err) return null;
  const e = err as { message?: unknown; error?: unknown; details?: unknown };
  const msg = `${String(e.message ?? e.error ?? err ?? '')} ${String(e.details ?? '')}`;

  const patterns = [
    /could not find the ['"]([a-zA-Z0-9_]+)['"] column/i,
    /column ['"]?(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)['"]? of relation/i,
    /column ['"]?(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)['"]? does not exist/i,
  ];
  for (const re of patterns) {
    const match = re.exec(msg);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

export interface ColumnFallbackOptions<T> {
  /** Columns eligible to be stripped individually when missing on the server. */
  optionalColumns: readonly string[];
  /** Shared persistent set of already-discovered missing columns for this table (optional). */
  knownMissing?: Set<string>;
  /** Extract error value from a resolved result (for non-throwing runners like syncCoordinator). */
  getError?: (result: T) => unknown;
  /** Optional predicate to skip retrying when result succeeded or was queued offline. */
  shouldRetry?: (result: T) => boolean;
  /** Hard retry cap (defaults to optionalColumns.length, capped at 12). */
  maxRetries?: number;
}

/**
 * Executes a write/upsert operation, stripping ONLY the specific missing optional
 * column reported by 42703/PGRST204 and retrying up to `maxRetries` times.
 */
export async function executeWithColumnFallback<T>(
  initialPayload: Record<string, any>,
  runner: (payload: Record<string, any>) => Promise<T>,
  options: ColumnFallbackOptions<T>
): Promise<{ result: T; strippedColumns: string[] }> {
  const optionalSet = new Set(options.optionalColumns.map((c) => c.toLowerCase()));
  const stripped = options.knownMissing ?? new Set<string>();
  const newlyStripped: string[] = [];
  const cap = Math.min(options.maxRetries ?? optionalSet.size, 12);

  const buildPayload = (): Record<string, any> => {
    if (stripped.size === 0) return { ...initialPayload };
    const next: Record<string, any> = {};
    for (const [key, value] of Object.entries(initialPayload)) {
      if (!stripped.has(key.toLowerCase())) {
        next[key] = value;
      }
    }
    return next;
  };

  let attempts = 0;
  while (true) {
    const payload = buildPayload();
    try {
      const result = await runner(payload);
      const errVal = options.getError ? options.getError(result) : undefined;
      const canCheckRetry = options.shouldRetry ? options.shouldRetry(result) : Boolean(errVal);
      if (!canCheckRetry || !isMissingColumnSchemaError(errVal) || attempts >= cap) {
        return { result, strippedColumns: newlyStripped };
      }
      const missingCol = extractMissingColumnName(errVal);
      if (!missingCol || !optionalSet.has(missingCol) || stripped.has(missingCol)) {
        return { result, strippedColumns: newlyStripped };
      }
      stripped.add(missingCol);
      newlyStripped.push(missingCol);
      attempts += 1;
    } catch (err) {
      if (!isMissingColumnSchemaError(err) || attempts >= cap) {
        throw err;
      }
      const missingCol = extractMissingColumnName(err);
      if (!missingCol || !optionalSet.has(missingCol) || stripped.has(missingCol)) {
        throw err;
      }
      stripped.add(missingCol);
      newlyStripped.push(missingCol);
      attempts += 1;
    }
  }
}

/**
 * Filters a comma-separated PostgREST select list, removing only columns known
 * to be missing so unrelated extended columns remain selected.
 */
export function filterSelectColumns(selectCsv: string, missingCols: ReadonlySet<string>): string {
  if (missingCols.size === 0) return selectCsv;
  return selectCsv
    .split(',')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const lower = part.toLowerCase();
      return !missingCols.has(lower);
    })
    .join(', ');
}
