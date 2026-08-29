/**
 * Array indexing that fails loudly instead of yielding `undefined`.
 *
 * The generators index fixed spec tables (week/amount/photo-caption lists) by loop
 * counter throughout. Under `noUncheckedIndexedAccess` every one of those reads is
 * `T | undefined`, and a throw is the honest way to discharge it: a spec row that
 * silently went missing would not crash the seed, it would quietly produce a demo
 * dataset with the wrong numbers in it — exactly what assertions.ts exists to prevent,
 * and only some of those numbers are asserted.
 */
export function at<T>(items: readonly T[], index: number, what = 'entry'): T {
  const value = items[index];
  if (value === undefined) {
    throw new Error(`[seed] no ${what} at index ${index} (length ${items.length})`);
  }
  return value;
}
