import { getSupabaseClient, isSupabaseConfigured, toValidUuid } from '../client';
import { requireTenantContext } from '../tenantContext';

export type AtriumStorageBucket =
  | 'expense-receipts'
  | 'bat-deliverables'
  | 'site-assets'
  | 'platform-attachments'
  | 'legal-vault'
  | 'logistics-pod'
  | 'btp-site-photos';

export interface StorageUploadOptions {
  bucket: AtriumStorageBucket;
  file: File;
  accountId?: string | null;
  businessId?: string | null;
  branchId?: string | null;
  prefix?: string;
}

export interface StorageUploadResult {
  success: boolean;
  storagePath?: string;
  signedUrl?: string;
  publicUrl?: string;
  localPreviewUrl?: string;
  error?: string;
}

const BUCKET_RULES: Record<
  AtriumStorageBucket,
  { maxBytes: number; allowedMimes: Set<string>; allowedExts: Set<string> }
> = {
  'expense-receipts': {
    maxBytes: 5 * 1024 * 1024,
    allowedMimes: new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    allowedExts: new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']),
  },
  'bat-deliverables': {
    maxBytes: 25 * 1024 * 1024,
    allowedMimes: new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/tiff',
      'image/svg+xml',
      'application/postscript',
      'application/illustrator',
    ]),
    allowedExts: new Set(['pdf', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'ai', 'eps', 'svg']),
  },
  'site-assets': {
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
    allowedExts: new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']),
  },
  'platform-attachments': {
    maxBytes: 25 * 1024 * 1024,
    allowedMimes: new Set([
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/tiff',
      'image/svg+xml',
      'application/postscript',
      'application/illustrator',
    ]),
    allowedExts: new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'svg', 'ai', 'eps']),
  },
  'legal-vault': {
    maxBytes: 15 * 1024 * 1024,
    allowedMimes: new Set([
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ]),
    allowedExts: new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'txt']),
  },
  'logistics-pod': {
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    allowedExts: new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']),
  },
  'btp-site-photos': {
    maxBytes: 15 * 1024 * 1024,
    allowedMimes: new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    allowedExts: new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']),
  },
};

export const EMPTY_MIME_ALLOWED_EXTS = new Set<string>(['ai', 'eps']);

export function validateFileForBucket(
  bucket: AtriumStorageBucket,
  file: Pick<File, 'name' | 'type' | 'size'>
): { valid: true } | { valid: false; reason: string } {
  const rules = BUCKET_RULES[bucket];
  if (!rules) {
    return { valid: false, reason: `Unknown storage bucket: ${bucket}.` };
  }
  if (file.size <= 0) {
    return { valid: false, reason: 'File is empty (0 bytes).' };
  }
  if (file.size > rules.maxBytes) {
    const maxMb = Math.round(rules.maxBytes / (1024 * 1024));
    return { valid: false, reason: `File exceeds ${maxMb} MB limit.` };
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();

  if (!ext || !rules.allowedExts.has(ext)) {
    return {
      valid: false,
      reason: `Unsupported file extension (.${ext || 'unknown'}).`,
    };
  }

  const emptyMimeAllowed = mime === '' && EMPTY_MIME_ALLOWED_EXTS.has(ext);
  if (!emptyMimeAllowed && !rules.allowedMimes.has(mime)) {
    return {
      valid: false,
      reason: `Unsupported or mismatched MIME type (${mime || 'empty'}) for .${ext}.`,
    };
  }

  return { valid: true };
}

function startsWithBytes(bytes: Uint8Array, prefix: number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[offset + i] !== prefix[i]) return false;
  }
  return true;
}

const SVG_DANGEROUS_PATTERN =
  /<script\b|<\s*(?:foreignObject|iframe|object|embed|applet)\b|\bon[a-z]+\s*=|(?:href|xlink:href|src|action|formaction)\s*=\s*["']?\s*(?:javascript:|vbscript:|data:text\/html)/i;

type ReadableBinary = Pick<File, 'name' | 'type' | 'size'> & {
  slice?: (start?: number, end?: number) => Blob | ReadableBinary;
  arrayBuffer?: () => Promise<ArrayBuffer>;
  text?: () => Promise<string>;
};

export async function validateFileContentForBucket(
  bucket: AtriumStorageBucket,
  file: ReadableBinary
): Promise<{ valid: true } | { valid: false; reason: string }> {
  const baseCheck = validateFileForBucket(bucket, file);
  if (!baseCheck.valid) return baseCheck;

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const headBlob: Pick<ReadableBinary, 'arrayBuffer' | 'text'> =
    typeof file.slice === 'function' ? file.slice(0, Math.min(file.size, 65536)) : file;

  if (ext === 'svg') {
    const rawSvg =
      typeof file.text === 'function'
        ? await file.text()
        : typeof headBlob.arrayBuffer === 'function'
        ? new TextDecoder().decode(await headBlob.arrayBuffer())
        : '';
    if (!/<svg\b/i.test(rawSvg)) {
      return { valid: false, reason: 'Invalid SVG markup: missing <svg> root element.' };
    }
    if (SVG_DANGEROUS_PATTERN.test(rawSvg)) {
      return {
        valid: false,
        reason: 'Blocked unsafe SVG payload containing active scripts or event handlers.',
      };
    }
    return { valid: true };
  }

  const buffer =
    typeof headBlob.arrayBuffer === 'function' ? await headBlob.arrayBuffer() : null;
  if (!buffer) {
    return { valid: false, reason: 'Unable to inspect binary file signature.' };
  }
  const bytes = new Uint8Array(buffer);

  if (ext === 'pdf') {
    if (!startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      return { valid: false, reason: 'Invalid PDF signature (expected %PDF- header).' };
    }
    return { valid: true };
  }
  if (ext === 'png') {
    if (!startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      return { valid: false, reason: 'Invalid PNG signature.' };
    }
    return { valid: true };
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    if (!startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
      return { valid: false, reason: 'Invalid JPEG signature.' };
    }
    return { valid: true };
  }
  if (ext === 'webp') {
    const isRiff = startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0);
    const isWebp = startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8);
    if (!isRiff || !isWebp) {
      return { valid: false, reason: 'Invalid WebP signature.' };
    }
    return { valid: true };
  }
  if (ext === 'avif') {
    const isFtyp = startsWithBytes(bytes, [0x66, 0x74, 0x79, 0x70], 4);
    const isAvifBrand =
      startsWithBytes(bytes, [0x61, 0x76, 0x69, 0x66], 8) ||
      startsWithBytes(bytes, [0x61, 0x76, 0x69, 0x73], 8);
    if (!isFtyp || !isAvifBrand) {
      return { valid: false, reason: 'Invalid AVIF signature.' };
    }
    return { valid: true };
  }
  if (ext === 'tif' || ext === 'tiff') {
    const isLittle = startsWithBytes(bytes, [0x49, 0x49, 0x2a, 0x00]);
    const isBig = startsWithBytes(bytes, [0x4d, 0x4d, 0x00, 0x2a]);
    if (!isLittle && !isBig) {
      return { valid: false, reason: 'Invalid TIFF signature.' };
    }
    return { valid: true };
  }
  if (ext === 'ai' || ext === 'eps') {
    const isPs = startsWithBytes(bytes, [0x25, 0x21, 0x50, 0x53]); // %!PS
    const isPdf = startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    const isDosEps = startsWithBytes(bytes, [0xc5, 0xd0, 0xd3, 0xc6]); // DOS binary EPS
    if (!isPs && !isPdf && !isDosEps) {
      return { valid: false, reason: 'Invalid PostScript/Illustrator header.' };
    }
    return { valid: true };
  }

  return { valid: false, reason: `Unsupported file signature for .${ext}.` };
}

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (typeof FileReader === 'undefined') {
      resolve(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `upload_${Date.now()}`;
}

export const storageService = {
  async uploadScopedFile(opts: StorageUploadOptions): Promise<StorageUploadResult> {
    const check = await validateFileContentForBucket(opts.bucket, opts.file);
    if (!check.valid) {
      return { success: false, error: check.reason };
    }

    const { accountId, branchId } = requireTenantContext({
      accountId: opts.accountId,
      branchId: opts.branchId,
    });
    const businessId = (opts.businessId || '').trim();
    if (!businessId) {
      return { success: false, error: 'Active business context is required for storage upload.' };
    }

    const pathAccount = toValidUuid(accountId);
    const pathBusiness = toValidUuid(businessId);
    const pathBranch = toValidUuid(branchId);
    const safePrefix = opts.prefix ? `${sanitizeFileName(opts.prefix)}_` : '';
    const storagePath = `${pathAccount}/${pathBusiness}/${pathBranch}/${safePrefix}${Date.now()}_${sanitizeFileName(opts.file.name)}`;

    const isImage =
      opts.file.type.startsWith('image/') && opts.file.type !== 'image/tiff';
    const localPreviewUrl = isImage ? await readFileAsDataUrl(opts.file) : undefined;

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured()) {
      return {
        success: false,
        error: 'Supabase Storage is offline or unconfigured.',
      };
    }

    try {
      const { error: uploadError } = await client.storage
        .from(opts.bucket)
        .upload(storagePath, opts.file, {
          upsert: false,
          contentType: opts.file.type || undefined,
        });

      if (uploadError) {
        return { success: false, error: uploadError.message || 'Storage upload failed.' };
      }

      const { data: signedData } = await client.storage
        .from(opts.bucket)
        .createSignedUrl(storagePath, 60 * 60); // 1 hour TTL for private buckets

      const { data: pubData } =
        opts.bucket === 'site-assets'
          ? client.storage.from(opts.bucket).getPublicUrl(storagePath)
          : { data: null };

      return {
        success: true,
        storagePath,
        signedUrl: signedData?.signedUrl || pubData?.publicUrl || localPreviewUrl,
        publicUrl: pubData?.publicUrl || localPreviewUrl,
        localPreviewUrl,
      };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Storage upload failed.',
      };
    }
  },

  async deleteScopedFiles(
    bucket: AtriumStorageBucket,
    storagePaths: string[]
  ): Promise<{ success: boolean; error?: string }> {
    const cleanPaths = Array.from(
      new Set(
        storagePaths
          .map((p) => String(p || '').trim())
          .filter((p) => p.length > 0 && !p.startsWith('data:'))
      )
    );
    if (cleanPaths.length === 0) return { success: true };

    const client = getSupabaseClient();
    if (!client || !isSupabaseConfigured()) {
      return { success: true };
    }

    try {
      const { error } = await client.storage.from(bucket).remove(cleanPaths);
      if (error) {
        return { success: false, error: error.message || 'Failed to delete storage objects.' };
      }
      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to delete storage objects.',
      };
    }
  },
};
