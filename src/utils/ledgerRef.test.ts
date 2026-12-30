import { describe, expect, it } from 'vitest';
import { orderIdFromLedgerRef } from './ledgerRef';

describe('orderIdFromLedgerRef', () => {
  it('reads the order id from order payment and refund refs', () => {
    expect(orderIdFromLedgerRef('order:ord_123')).toBe('ord_123');
    expect(orderIdFromLedgerRef('refund:ord_123:full')).toBe('ord_123');
    expect(orderIdFromLedgerRef('refund:ord_123')).toBe('ord_123');
  });

  it('is null for entries with no order', () => {
    expect(orderIdFromLedgerRef(null)).toBeNull();
    expect(orderIdFromLedgerRef('razorpay_payment:pay_1')).toBeNull();
    expect(orderIdFromLedgerRef('opening:wal_1')).toBeNull();
    expect(orderIdFromLedgerRef('order:')).toBeNull();
  });
});
