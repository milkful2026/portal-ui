import { describe, expect, it } from 'vitest';
import { OfflineSaleChange } from '../api/types';
import {
  istToday,
  referenceRequired,
  rupeesToPaise,
  summarizeChange,
  validatePrice,
  validateQuantity,
  validateReason,
  validateReference,
  validateSaleDate,
} from './offlineSale';

describe('offline sale rules', () => {
  it('requires a reference for UPI, bank transfer and cheque only', () => {
    expect(['UPI', 'BANK_TRANSFER', 'CHEQUE'].every((m) => referenceRequired(m as 'UPI'))).toBe(true);
    expect(referenceRequired('CASH')).toBe(false);
    expect(referenceRequired('CREDIT')).toBe(false);
    expect(validateReference('UPI', '  ')).toBe('Enter the payment reference');
    expect(validateReference('CASH', '')).toBeNull();
    expect(validateReference('CASH', 'x'.repeat(65))).toMatch(/under 65/);
  });

  it('converts rupees to whole paise', () => {
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('0.30')).toBe(30);
    expect(rupeesToPaise('25')).toBe(2500);
    expect(rupeesToPaise('1000000')).toBe(100_000_000);
    expect(rupeesToPaise('1000000.01')).toBeNull();
    expect(rupeesToPaise('1.234')).toBeNull();
    expect(rupeesToPaise('-1')).toBeNull();
    expect(validatePrice('')).toBe('Enter a price');
    expect(validatePrice('0')).toBeNull();
  });

  it('checks quantities and reasons', () => {
    expect(validateQuantity('0')).toMatch(/1 to/);
    expect(validateQuantity('1.5')).toBe('Use a whole number');
    expect(validateQuantity('100000')).toBeNull();
    expect(validateReason('ab')).toMatch(/at least 3/);
    expect(validateReason('   ok   ')).toMatch(/at least 3/);
    expect(validateReason('fine')).toBeNull();
  });

  it("uses India's date around midnight", () => {
    // 19:00 UTC is 00:30 IST the next day.
    expect(istToday(new Date('2026-12-15T19:00:00Z'))).toBe('2026-12-16');
    expect(istToday(new Date('2026-12-15T18:00:00Z'))).toBe('2026-12-15');
    expect(validateSaleDate('2026-12-17', '2026-12-16')).toBe("Sale date can't be in the future");
    expect(validateSaleDate('2019-01-01', '2026-12-16')).toBeNull();
  });
});

describe('summarizeChange', () => {
  const name = (id: string) => ({ p1: 'Buffalo Milk 500ml', p2: 'Set Curd', p3: 'Cow Milk' })[id] ?? id;
  const base: Omit<OfflineSaleChange, 'before' | 'after' | 'action'> = {
    revision: 2,
    changedByAdminId: 'admin-1',
    reason: 'Customer returned 10',
    changedAt: null,
  };

  it('lists quantity, price, added and removed lines and payment changes', () => {
    const change: OfflineSaleChange = {
      ...base,
      action: 'EDIT',
      before: {
        saleDate: '2026-12-10',
        paymentMethod: 'CASH',
        paymentReference: null,
        lines: [
          { productId: 'p1', quantity: 50, unitPricePaise: 2500 },
          { productId: 'p2', quantity: 5, unitPricePaise: 4000 },
        ],
      },
      after: {
        saleDate: '2026-12-10',
        paymentMethod: 'UPI',
        paymentReference: '4182',
        lines: [
          { productId: 'p1', quantity: 40, unitPricePaise: 2600 },
          { productId: 'p3', quantity: 2, unitPricePaise: 6800 },
        ],
      },
    };
    expect(summarizeChange(change, name)).toEqual([
      'Payment: Cash → UPI (ref 4182)',
      'Qty Buffalo Milk 500ml: 50 → 40',
      'Price Buffalo Milk 500ml: ₹25.00 → ₹26.00',
      'Added Cow Milk × 2',
      'Removed Set Curd × 5',
    ]);
  });

  it('describes payment and cancel rows', () => {
    expect(
      summarizeChange(
        { ...base, action: 'PAID', before: {}, after: { settledVia: 'UPI', settledReference: '998877', settledOn: '2026-12-12' } },
        name,
      ),
    ).toEqual(['Paid on 2026-12-12 via UPI, ref 998877']);
    expect(summarizeChange({ ...base, action: 'CANCEL', before: {}, after: {} }, name)).toEqual([
      'Sale cancelled; stock returned',
    ]);
  });
});
