const DOLLARS_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Dollar string -> integer cents, or `null` when the input isn't a valid amount.
 * Split-and-pad rather than `Math.round(Number(value) * 100)`, which rounds the
 * wrong way for amounts with no exact binary form (8.115 -> 811, not 812).
 */
export function dollarsToCents(value: string): number | null {
  const trimmed = value.trim();
  if (!DOLLARS_PATTERN.test(trimmed)) return null;
  const [whole, fraction = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
