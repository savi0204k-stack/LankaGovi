export const MAX_DAMAGE_IMAGES = 4;
export const MAX_RAW_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB per photo
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * Validates that a data URL is strictly a base64-encoded JPEG, PNG, or WebP image.
 * Prevents rendering SVG or non-image data URIs.
 */
export function isSafeImageDataUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/**
 * Validates a file's MIME type and size before client-side compression.
 */
export function validateDamageImageMeta(params: {
  type: string;
  size: number;
  existingCount: number;
}): { ok: boolean; error?: string } {
  if (params.existingCount >= MAX_DAMAGE_IMAGES) {
    return {
      ok: false,
      error: `You can attach up to ${MAX_DAMAGE_IMAGES} photos per collection.`,
    };
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.has(params.type.toLowerCase())) {
    return {
      ok: false,
      error: 'Please choose a JPG, PNG, or WebP photo.',
    };
  }
  if (!Number.isFinite(params.size) || params.size <= 0) {
    return {
      ok: false,
      error: 'That file appears to be empty.',
    };
  }
  if (params.size > MAX_RAW_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Each photo must be smaller than 8 MB.',
    };
  }
  return { ok: true };
}
