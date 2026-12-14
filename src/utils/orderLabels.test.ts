import { describe, expect, it } from 'vitest';
import { AdminOrder } from '../api/types';
import { cancellationSummary, failureReasonLabel, validateCancelReason } from './orderLabels';

const ORDER = { cancelledBy: null, adminCancelNote: null, cancelReason: null } as unknown as AdminOrder;

describe('validateCancelReason', () => {
  it('needs a reason of at most 500 characters', () => {
    expect(validateCancelReason('   ')).toBe('Enter a reason for cancelling.');
    expect(validateCancelReason('x'.repeat(501))).toBe('Keep the reason under 500 characters.');
    expect(validateCancelReason(` ${'x'.repeat(500)} `)).toBeNull();
  });
});

describe('cancellationSummary', () => {
  it("shows the admin's note or the customer's reason", () => {
    expect(cancellationSummary(ORDER)).toBeNull();
    expect(cancellationSummary({ ...ORDER, cancelledBy: 'ADMIN', adminCancelNote: 'Damaged stock' })).toBe(
      'Damaged stock',
    );
    expect(cancellationSummary({ ...ORDER, cancelledBy: 'CUSTOMER', cancelReason: 'NOT_HOME' })).toBe('Not at home');
    expect(cancellationSummary({ ...ORDER, cancelledBy: 'CUSTOMER' })).toBe('Cancelled by the customer');
  });
});

describe('failureReasonLabel', () => {
  it('words known reasons and passes others through', () => {
    expect(failureReasonLabel('CUTOFF_PASSED')).toBe('Not charged before the cut-off');
    expect(failureReasonLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
    expect(failureReasonLabel(null)).toBeNull();
  });
});
