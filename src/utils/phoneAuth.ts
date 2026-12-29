/**
 * Normalizes Sri Lankan (and international E.164) phone numbers for Firebase Phone Auth.
 * Examples:
 *  - "077 123 4567" -> "+94771234567"
 *  - "771234567"    -> "+94771234567"
 *  - "+94771234567" -> "+94771234567"
 *  - "94771234567"  -> "+94771234567"
 * Returns null if the input cannot be normalized to a valid E.164 number.
 */
export function normalizeSriLankanPhone(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // Already prefixed with +
  if (hasPlus) {
    if (digits.startsWith('94')) {
      // Sri Lanka E.164: +94 followed by 9 digits (e.g., 771234567)
      return digits.length === 11 ? `+${digits}` : null;
    }
    // Generic international E.164 (8–15 digits)
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  // Starts with country code 94 without +
  if (digits.startsWith('94') && digits.length === 11) {
    return `+${digits}`;
  }

  // Standard Sri Lankan local format: 07XXXXXXXX (10 digits)
  if (digits.startsWith('0') && digits.length === 10) {
    return `+94${digits.slice(1)}`;
  }

  // Short local format without leading 0: 7XXXXXXXX (9 digits)
  if (digits.startsWith('7') && digits.length === 9) {
    return `+94${digits}`;
  }

  return null;
}

/**
 * Validates a 6-digit SMS OTP code.
 */
export function sanitizeOtpCode(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 6);
}

export function isValidOtpCode(raw: string): boolean {
  return /^\d{6}$/.test(String(raw || '').trim());
}

/**
 * Formats an E.164 Sri Lankan number neatly for display (e.g. "+94 77 123 4567").
 */
export function formatPhoneDisplay(e164: string): string {
  const digits = String(e164 || '').replace(/\D/g, '');
  if (digits.startsWith('94') && digits.length === 11) {
    return `+94 ${digits.slice(2, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return e164;
}
