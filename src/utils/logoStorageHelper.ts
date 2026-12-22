import type { LogoValidationResult } from '../lib/cards/logoSanitizer';
import { storageService } from '../lib/supabase/services/storageService';

export function extractSiteAssetPathFromUrl(url?: string | null): string | null {
  const clean = (url || '').trim();
  if (!clean || !clean.includes('/site-assets/')) return null;
  const idx = clean.indexOf('/site-assets/');
  const rawPath = clean.slice(idx + '/site-assets/'.length).split('?')[0].split('#')[0];
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

export async function deleteSiteAssetByUrl(url?: string | null): Promise<void> {
  const path = extractSiteAssetPathFromUrl(url);
  if (!path) return;
  try {
    await storageService.deleteScopedFiles('site-assets', [path]);
  } catch {
    // Non-fatal storage cleanup failure
  }
}

export async function uploadSanitizedLogoToSiteAssets(params: {
  processed: LogoValidationResult;
  accountId?: string;
  businessId?: string;
  branchId?: string | null;
  previousLogoUrl?: string | null;
  prefix?: string;
}): Promise<string> {
  const { processed, accountId, businessId, branchId, previousLogoUrl, prefix = 'logo' } = params;
  const fallback = processed.dataUrl || '';
  if (!fallback || !businessId) return fallback;

  let resolvedUrl = fallback;
  try {
    const blobRes = await fetch(fallback);
    const cleanBlob = await blobRes.blob();
    const ext =
      processed.mime === 'image/svg+xml'
        ? 'svg'
        : processed.mime === 'image/webp'
        ? 'webp'
        : 'png';
    const cleanFile = new File([cleanBlob], `logo.${ext}`, {
      type: processed.mime || 'image/webp',
    });
    const uploaded = await storageService.uploadScopedFile({
      bucket: 'site-assets',
      file: cleanFile,
      accountId,
      businessId,
      branchId: branchId || undefined,
      prefix,
    });
    if (uploaded.publicUrl && uploaded.publicUrl !== fallback) {
      resolvedUrl = uploaded.publicUrl;
      const oldPath = extractSiteAssetPathFromUrl(previousLogoUrl);
      const nextPath = extractSiteAssetPathFromUrl(resolvedUrl);
      if (oldPath && oldPath !== nextPath) {
        void storageService.deleteScopedFiles('site-assets', [oldPath]);
      }
    }
  } catch {
    // Offline / local preview safe: keep sanitized data URL
  }
  return resolvedUrl;
}
