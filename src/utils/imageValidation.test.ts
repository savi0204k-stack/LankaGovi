import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeImageDataUrl,
  MAX_DAMAGE_IMAGES,
  validateDamageImageMeta,
} from './imageValidation';

test('isSafeImageDataUrl accepts only base64 jpeg, png, and webp data URIs', () => {
  assert.equal(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);

  assert.equal(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageDataUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageDataUrl('https://example.com/photo.jpg'), false);
  assert.equal(isSafeImageDataUrl(''), false);
});

test('validateDamageImageMeta enforces allowed types, size limits, and photo count', () => {
  assert.equal(
    validateDamageImageMeta({ type: 'image/jpeg', size: 250_000, existingCount: 0 }).ok,
    true
  );
  assert.equal(
    validateDamageImageMeta({ type: 'image/svg+xml', size: 1000, existingCount: 0 }).ok,
    false
  );
  assert.equal(
    validateDamageImageMeta({ type: 'image/png', size: 10 * 1024 * 1024, existingCount: 0 }).ok,
    false
  );
  assert.equal(
    validateDamageImageMeta({
      type: 'image/webp',
      size: 120_000,
      existingCount: MAX_DAMAGE_IMAGES,
    }).ok,
    false
  );
});
