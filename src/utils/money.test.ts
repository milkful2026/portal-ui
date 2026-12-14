import { describe, expect, it } from 'vitest';
import { formatPaise } from './money';

describe('formatPaise', () => {
  it('shows rupees with paise', () => {
    expect(formatPaise(12345)).toBe('₹123.45');
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(12345678)).toBe('₹1,23,456.78');
  });

  it('marks debits, and credits when signed', () => {
    expect(formatPaise(-6800)).toBe('-₹68.00');
    expect(formatPaise(6800, { signed: true })).toBe('+₹68.00');
    expect(formatPaise(0, { signed: true })).toBe('₹0.00');
  });
});
