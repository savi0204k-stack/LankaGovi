import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPhoneDisplay,
  isValidOtpCode,
  normalizeSriLankanPhone,
  sanitizeOtpCode,
} from './phoneAuth.ts';

test('normalizeSriLankanPhone accepts local, spaced, and E.164 formats', () => {
  assert.equal(normalizeSriLankanPhone('0771234567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('077 123 4567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('071-456-7890'), '+94714567890');
  assert.equal(normalizeSriLankanPhone('771234567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('94771234567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('+94771234567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('+94 77 123 4567'), '+94771234567');
  assert.equal(normalizeSriLankanPhone('+447911123456'), '+447911123456');
});

test('normalizeSriLankanPhone rejects invalid or incomplete numbers', () => {
  assert.equal(normalizeSriLankanPhone(''), null);
  assert.equal(normalizeSriLankanPhone('077123'), null);
  assert.equal(normalizeSriLankanPhone('abc'), null);
  assert.equal(normalizeSriLankanPhone('+9477123'), null);
  assert.equal(normalizeSriLankanPhone('077123456789'), null);
});

test('sanitizeOtpCode and isValidOtpCode enforce 6 numeric digits', () => {
  assert.equal(sanitizeOtpCode('12 3a4-5678'), '123456');
  assert.equal(isValidOtpCode('123456'), true);
  assert.equal(isValidOtpCode('12345'), false);
  assert.equal(isValidOtpCode('12a456'), false);
  assert.equal(isValidOtpCode('1234567'), false);
});

test('formatPhoneDisplay formats Sri Lankan E.164 numbers cleanly', () => {
  assert.equal(formatPhoneDisplay('+94771234567'), '+94 77 123 4567');
  assert.equal(formatPhoneDisplay('+447911123456'), '+447911123456');
});
