import { validateDamageImageMeta } from './imageValidation';

const MAX_DIMENSION = 640;
const JPEG_QUALITY = 0.65;
const TARGET_MAX_CHARS = 160_000;

/**
 * Compresses an uploaded browser image File into a compact JPEG data URL
 * so multiple optional damage photos fit comfortably within Firestore's 1MB document limit.
 */
export async function compressDamageImageFile(
  file: File,
  existingCount: number
): Promise<{ dataUrl: string; name: string }> {
  const check = validateDamageImageMeta({
    type: file.type,
    size: file.size,
    existingCount,
  });
  if (!check.ok) {
    throw new Error(check.error || 'Invalid image file.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  if (dataUrl.length > TARGET_MAX_CHARS) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.45);
  }
  return {
    dataUrl,
    name: file.name || 'damage-photo.jpg',
  };
}

/**
 * Center-crops and compresses a Collector or Trader profile picture into a compact
 * 256x256 square JPEG data URL suitable for fast real-time sync and offline caching.
 */
export async function compressProfilePhotoFile(file: File): Promise<string> {
  const check = validateDamageImageMeta({
    type: file.type,
    size: file.size,
    existingCount: 0,
  });
  if (!check.ok) {
    throw new Error(check.error || 'Please choose a JPG, PNG, or WebP photo.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read photo file.'));
    };
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode photo file.'));
    el.src = rawDataUrl;
  });

  const size = 256;
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.floor((img.width - side) / 2));
  const sy = Math.max(0, Math.floor((img.height - side) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser.');
  }
  ctx.fillStyle = '#E1EEE5';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  if (dataUrl.length > 120_000) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.6);
  }
  return dataUrl;
}

