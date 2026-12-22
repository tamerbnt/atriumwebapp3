export class TenantContextMissingError extends Error {
  public readonly code = 'TENANT_CONTEXT_MISSING' as const;

  constructor(message = 'TENANT_CONTEXT_MISSING: Active tenant account and branch context are required.') {
    super(message);
    this.name = 'TenantContextMissingError';
  }
}

/**
 * Demo mode is permanently disabled in production builds.
 */
export function isDemoModeEnabled(): boolean {
  return false;
}

/**
 * Resolves the first non-empty tenant account ID across explicit candidates,
 * or fails closed by throwing TenantContextMissingError.
 */
export function requireTenantAccountId(
  ...candidates: Array<string | null | undefined>
): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  throw new TenantContextMissingError(
    'TENANT_CONTEXT_MISSING: Missing accountId on write path; fallback tenant assignment is disabled.'
  );
}

/**
 * Requires both accountId and branchId to be non-empty before building any DB trace envelope
 * or queueing an offline mutation.
 */
export function requireTenantContext(ctx: {
  accountId?: string | null;
  branchId?: string | null;
}): { accountId: string; branchId: string } {
  const accountId = requireTenantAccountId(ctx.accountId);
  const branchId =
    typeof ctx.branchId === 'string' && ctx.branchId.trim().length > 0 ? ctx.branchId.trim() : '';
  if (!branchId) {
    throw new TenantContextMissingError(
      'TENANT_CONTEXT_MISSING: Missing branchId on write path; refusing unscoped mutation.'
    );
  }
  return { accountId, branchId };
}

export class ActorContextMissingError extends Error {
  public readonly code = 'ACTOR_CONTEXT_MISSING' as const;

  constructor(
    message = 'ACTOR_CONTEXT_MISSING: Active authenticated staffId is required on write path.'
  ) {
    super(message);
    this.name = 'ActorContextMissingError';
  }
}

/**
 * Resolves the first non-empty actor staffId across explicit candidates,
 * or fails closed by throwing ActorContextMissingError.
 */
export function requireActorStaffId(
  ...candidates: Array<string | null | undefined>
): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  throw new ActorContextMissingError(
    'ACTOR_CONTEXT_MISSING: Missing staffId on write path; fallback actor assignment is disabled.'
  );
}

