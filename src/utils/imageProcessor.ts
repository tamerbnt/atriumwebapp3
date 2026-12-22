/**
 * Client-side image resize, WebP/JPEG normalization, and explicit HEIC/HEIF handling
 * before uploading logos, covers, and website showcase photos to `site-assets`.
 */

export interface ProcessedUploadImage {
  file: File;
  width: number;
  height: number;
  dataUrl: string;
  wasResized: boolean;
}

export function isHeicOrHeifFile(file: Pick<File, 'name' | 'type'>): boolean {
  const name = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
    img.src = src;
  });
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('FILE_READ_FAILED'));
    };
    reader.onerror = () => reject(new Error('FILE_READ_FAILED'));
    reader.readAsDataURL(blob);
  });
}

export async function processImageForSiteUpload(
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    minWidth?: number;
    minHeight?: number;
    quality?: number;
  }
): Promise<{ ok: true; result: ProcessedUploadImage } | { ok: false; error: string }> {
  const maxWidth = options?.maxWidth ?? 1600;
  const maxHeight = options?.maxHeight ?? 1600;
  const quality = options?.quality ?? 0.86;

  if (file.size <= 0) {
    return { ok: false, error: 'Image file is empty.' };
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'svg' || file.type === 'image/svg+xml') {
    return {
      ok: false,
      error:
        'SVG uploads are not supported for website assets. Please upload a raster image (JPG, PNG, WebP, or AVIF).',
    };
  }

  if (typeof document === 'undefined') {
    return { ok: false, error: 'Canvas image processing requires a browser environment.' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadHtmlImage(objectUrl);
    } catch (decodeErr) {
      if (isHeicOrHeifFile(file)) {
        return {
          ok: false,
          error:
            'HEIC/HEIF photo could not be decoded by this browser. Please enable "Most Compatible" (JPEG) in Camera settings or convert to JPG/PNG/WebP.',
        };
      }
      return {
        ok: false,
        error:
          decodeErr instanceof Error
            ? `Unsupported or corrupted image (${decodeErr.message}).`
            : 'Unsupported or corrupted image.',
      };
    }

    const srcW = img.naturalWidth || img.width || maxWidth;
    const srcH = img.naturalHeight || img.height || maxHeight;
    if (options?.minWidth && srcW < options.minWidth) {
      return {
        ok: false,
        error: `Image width (${srcW}px) is below minimum required (${options.minWidth}px).`,
      };
    }
    if (options?.minHeight && srcH < options.minHeight) {
      return {
        ok: false,
        error: `Image height (${srcH}px) is below minimum required (${options.minHeight}px).`,
      };
    }
    const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));
    const wasResized = scale < 1 || isHeicOrHeifFile(file);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Unable to initialize 2D image context.' };
    }
    ctx.drawImage(img, 0, 0, outW, outH);

    let blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', quality);
    });
    let targetMime: 'image/webp' | 'image/png' = 'image/webp';
    let targetExt: 'webp' | 'png' = 'webp';

    // Fallback to PNG if browser lacks WebP encoding support
    if (!blob || blob.type !== 'image/webp') {
      blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
      });
      targetMime = 'image/png';
      targetExt = 'png';
    } else if (file.type === 'image/png' && !isHeicOrHeifFile(file)) {
      // Keep PNG only if it is already smaller than the re-encoded WebP
      const pngBlob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
      });
      if (pngBlob && pngBlob.size < blob.size) {
        blob = pngBlob;
        targetMime = 'image/png';
        targetExt = 'png';
      }
    }

    if (!blob) {
      return { ok: false, error: 'Failed to encode resized image.' };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'site_asset';
    const normalizedFile = new File([blob], `${baseName}.${targetExt}`, {
      type: targetMime,
      lastModified: Date.now(),
    });
    const dataUrl = await readAsDataUrl(normalizedFile);

    return {
      ok: true,
      result: {
        file: normalizedFile,
        width: outW,
        height: outH,
        dataUrl,
        wasResized,
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
