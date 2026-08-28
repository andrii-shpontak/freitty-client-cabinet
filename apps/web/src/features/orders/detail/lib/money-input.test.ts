import { describe, expect, it } from 'vitest';
import { dollarsToCents } from './money-input';

describe('dollarsToCents', () => {
  it('converts whole dollars', () => {
    expect(dollarsToCents('12')).toBe(1200);
  });

  it('pads a single decimal place', () => {
    expect(dollarsToCents('12.5')).toBe(1250);
  });

  it('keeps two decimal places exact', () => {
    expect(dollarsToCents('8.11')).toBe(811);
    expect(dollarsToCents('0.01')).toBe(1);
  });

  it('never produces a float for amounts binary floating point cannot hold', () => {
    expect(dollarsToCents('1.15')).toBe(115);
    expect(dollarsToCents('4.35')).toBe(435);
    expect(Number.isInteger(dollarsToCents('1.15'))).toBe(true);
  });

  it('rejects anything that is not a positive two-decimal amount', () => {
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('abc')).toBeNull();
    expect(dollarsToCents('-4')).toBeNull();
    expect(dollarsToCents('1.234')).toBeNull();
    expect(dollarsToCents('1,5')).toBeNull();
  });
});
