import {
  AdminOrder,
  CustomerCancelReason,
  LedgerType,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  RefundState,
} from '../api/types';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  CREATED: 'Created',
  CONFIRMED: 'Confirmed',
  PAYMENT_FAILED: 'Payment failed',
  FAILED: 'Failed',
  NEEDS_ATTENTION: 'Needs attention',
  CANCELLED: 'Cancelled',
};

export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  SUBSCRIPTION: 'Subscription',
  CHECKOUT: 'One-time',
  OFFLINE: 'Offline',
};

export const REFUND_STATE_LABELS: Record<RefundState, string> = {
  PENDING: 'Refund pending',
  REFUNDED: 'Refunded to wallet',
  NOT_REQUIRED: 'No refund needed',
};

export const CUSTOMER_CANCEL_REASON_LABELS: Record<CustomerCancelReason, string> = {
  ORDERED_BY_MISTAKE: 'Ordered by mistake',
  NOT_HOME: 'Not at home',
  CHANGED_MIND: 'Changed their mind',
  OTHER: 'Other',
};

export const LEDGER_TYPE_LABELS: Record<LedgerType, string> = {
  OPENING: 'Opening',
  RECHARGE: 'Recharge',
  ORDER_DEBIT: 'Order payment',
  REFUND: 'Refund',
  CASHBACK: 'Cashback',
  REFERRAL_CREDIT: 'Referral credit',
  ADJUSTMENT: 'Adjustment',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  CREATED: 'Created',
  CONFIRMING: 'Confirming',
  CONFIRMED: 'Confirmed',
  FAILED: 'Failed',
};

/** The order service's failure reasons, in words. */
const FAILURE_REASON_LABELS: Record<string, string> = {
  CUTOFF_PASSED: 'Not charged before the cut-off',
  SWEEP_EXHAUSTED: 'Gave up after repeated retries',
  CUSTOMER_CANCELLED: 'Cancelled by the customer',
  ADMIN_CANCELLED: 'Cancelled by an admin',
  INSUFFICIENT_BALANCE: 'Not enough wallet balance',
  WALLET_NOT_ACTIVE: "Customer's wallet isn't active",
};

export function failureReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return FAILURE_REASON_LABELS[reason] ?? reason;
}

/** "Cancelled by an admin: Damaged stock" / "Cancelled by the customer:
 * Not at home" — why a cancelled order was cancelled. */
export function cancellationSummary(order: AdminOrder): string | null {
  if (order.cancelledBy === 'ADMIN') return order.adminCancelNote ?? 'Cancelled by an admin';
  if (order.cancelledBy === 'CUSTOMER') {
    return order.cancelReason ? CUSTOMER_CANCEL_REASON_LABELS[order.cancelReason] : 'Cancelled by the customer';
  }
  return null;
}

export const CANCEL_REASON_MAX = 500;

/** The Cancel order reason, checked the same way the server does. */
export function validateCancelReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (!trimmed) return 'Enter a reason for cancelling.';
  if (trimmed.length > CANCEL_REASON_MAX) return `Keep the reason under ${CANCEL_REASON_MAX} characters.`;
  return null;
}
