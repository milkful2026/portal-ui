import { describe, expect, it } from 'vitest';
import { AdminPayment, InventoryItem } from '../api/types';
import { dailyPaymentTotals, istDay, istDaysAgo, paymentTotals, stockAlerts } from './dashboardMetrics';

function item(productId: string, available: number, threshold: number, overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    productId,
    onHand: available,
    reserved: 0,
    available,
    stockState: available > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
    lowStockThreshold: threshold,
    sellingEnabled: true,
    ...overrides,
  };
}

function payment(amountPaise: number, status: AdminPayment['status'], createdAt: string | null): AdminPayment {
  return {
    paymentId: crypto.randomUUID(),
    purpose: 'WALLET_RECHARGE',
    status,
    amountPaise,
    currency: 'INR',
    method: 'upi',
    razorpayOrderId: null,
    razorpayPaymentId: null,
    failureReason: null,
    userId: 'u1',
    failureCode: null,
    capturedAt: null,
    createdAt,
    updatedAt: null,
  };
}

describe('istDay / istDaysAgo', () => {
  it('uses the India calendar day, not UTC', () => {
    // 20:00 UTC on 14 Dec is 01:30 IST on 15 Dec.
    expect(istDay(new Date('2026-12-14T20:00:00Z'))).toBe('2026-12-15');
    expect(istDay(new Date('2026-12-14T18:00:00Z'))).toBe('2026-12-14');
  });

  it('counts back whole days', () => {
    const now = new Date('2026-12-14T06:00:00Z');
    expect(istDaysAgo(0, now)).toBe('2026-12-14');
    expect(istDaysAgo(6, now)).toBe('2026-12-08');
  });
});

describe('stockAlerts', () => {
  it('flags out-of-stock and below-threshold items, out of stock first', () => {
    const alerts = stockAlerts([
      item('plenty', 500, 100),
      item('low-a', 40, 50),
      item('gone', 0, 50),
      item('low-b', 10, 30),
      item('at-threshold', 30, 30),
    ]);
    expect(alerts.map((a) => [a.item.productId, a.kind])).toEqual([
      ['gone', 'OUT'],
      ['low-b', 'LOW'],
      ['low-a', 'LOW'],
    ]);
  });

  it('treats a product switched off for selling as out of stock', () => {
    const alerts = stockAlerts([item('off', 0, 10, { onHand: 200, sellingEnabled: false, stockState: 'OUT_OF_STOCK' })]);
    expect(alerts).toEqual([expect.objectContaining({ kind: 'OUT' })]);
  });
});

describe('paymentTotals', () => {
  it('sums confirmed payments for the period and for today (IST)', () => {
    const totals = paymentTotals(
      [
        payment(10000, 'CONFIRMED', '2026-12-14T04:00:00Z'), // today IST
        payment(5000, 'CONFIRMED', '2026-12-13T19:00:00Z'), // 00:30 IST on the 14th: today
        payment(20000, 'CONFIRMED', '2026-12-12T10:00:00Z'), // earlier
        payment(99999, 'FAILED', '2026-12-14T05:00:00Z'), // not counted
        payment(7000, 'CONFIRMING', '2026-12-14T05:00:00Z'), // not counted
      ],
      '2026-12-14',
    );
    expect(totals).toEqual({ todayPaise: 15000, todayCount: 2, periodPaise: 35000, periodCount: 3 });
  });
});

describe('dailyPaymentTotals', () => {
  it('adds up confirmed payments per IST day, zero-filling empty days', () => {
    const days = ['2026-12-12', '2026-12-13', '2026-12-14'];
    const totals = dailyPaymentTotals(
      [
        payment(10000, 'CONFIRMED', '2026-12-14T04:00:00Z'),
        payment(5000, 'CONFIRMED', '2026-12-13T19:00:00Z'), // 00:30 IST on the 14th
        payment(20000, 'CONFIRMED', '2026-12-12T10:00:00Z'),
        payment(99999, 'FAILED', '2026-12-13T05:00:00Z'),
        payment(3000, 'CONFIRMED', '2026-12-01T05:00:00Z'), // outside the days
      ],
      days,
    );
    expect(totals).toEqual([
      { day: '2026-12-12', paise: 20000, count: 1 },
      { day: '2026-12-13', paise: 0, count: 0 },
      { day: '2026-12-14', paise: 15000, count: 2 },
    ]);
  });
});
