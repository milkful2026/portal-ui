/**
 * In-memory orders, wallet ledger and payments for MSW (Orders and
 * Transactions pages). Reset on page reload, like the rest of db.ts.
 * Customers are identified by a stand-in Cognito sub, `sub-<customer id>`.
 * Delivery dates are relative to today so some orders can still be
 * cancelled and some can't.
 */
import {
  AdminOrder,
  AdminPayment,
  LedgerType,
  OrderSource,
  OrderStatus,
  PaymentEventSummary,
  WalletLedgerEntry,
} from '../api/types';
import { catalogProducts, customerAccounts } from './db';

export function customerSub(customerId: string): string {
  return `sub-${customerId}`;
}

/** YYYY-MM-DD for today + `days` (local time). */
export function isoDay(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function at(days: number, hour = 8): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

export type MockOrder = Omit<AdminOrder, 'adminCanCancel' | 'cancellableUntil'>;

function order(
  n: number,
  customerId: string,
  deliveryInDays: number,
  status: OrderStatus,
  source: OrderSource,
  items: [number, number][],
): MockOrder {
  const lines = items.map(([product, quantity]) => ({ productId: `catalog-product-${product}`, quantity }));
  const amountPaise = lines.reduce((sum, line) => {
    const price = catalogProducts.find((p) => p.id === line.productId)?.price ?? 50;
    return sum + price * 100 * line.quantity;
  }, 0);
  const createdAt = at(deliveryInDays - 1, 18);
  const confirmed = status === 'CONFIRMED' || status === 'CANCELLED';
  return {
    orderId: `ord_${String(n).padStart(4, '0')}`,
    source,
    checkoutId: source === 'CHECKOUT' ? `chk_${n}` : null,
    items: lines,
    subscriptionId: source === 'SUBSCRIPTION' ? `sub_plan_${customerId}` : null,
    productId: source === 'SUBSCRIPTION' ? lines[0].productId : null,
    quantity: source === 'SUBSCRIPTION' ? lines[0].quantity : null,
    amountPaise,
    deliveryDate: isoDay(deliveryInDays),
    status,
    failureReason: status === 'PAYMENT_FAILED' ? 'INSUFFICIENT_BALANCE' : status === 'NEEDS_ATTENTION' ? 'SWEEP_EXHAUSTED' : null,
    createdAt,
    confirmedAt: confirmed ? createdAt : null,
    cancelReason: null,
    cancelledAt: null,
    refundState: null,
    userId: customerSub(customerId),
    chargeState: source === 'CHECKOUT' ? (confirmed ? 'CHARGED' : 'NOT_CHARGED') : null,
    refundedAt: null,
    cancelledBy: null,
    cancelledByAdminId: null,
    adminCancelNote: null,
  };
}

function seedOrders(): MockOrder[] {
  const list: MockOrder[] = [
    // ord_0001: tomorrow's delivery for Priya — can be cancelled.
    order(1, 'customer-1', 1, 'CONFIRMED', 'SUBSCRIPTION', [[1, 2]]),
    order(2, 'customer-2', 1, 'CONFIRMED', 'CHECKOUT', [[1, 10], [4, 5]]),
    order(3, 'customer-1', 2, 'CREATED', 'CHECKOUT', [[5, 1]]),
    order(4, 'customer-3', 0, 'PAYMENT_FAILED', 'SUBSCRIPTION', [[2, 1]]),
    order(5, 'customer-4', 0, 'NEEDS_ATTENTION', 'CHECKOUT', [[3, 4]]),
  ];
  // A customer's own cancellation, already refunded.
  const cancelled = order(6, 'customer-2', 2, 'CANCELLED', 'CHECKOUT', [[2, 2]]);
  Object.assign(cancelled, {
    cancelledBy: 'CUSTOMER',
    cancelReason: 'NOT_HOME',
    failureReason: 'CUSTOMER_CANCELLED',
    cancelledAt: at(0, 9),
    refundState: 'REFUNDED',
    refundedAt: at(0, 9),
  });
  list.push(cancelled);
  // Past deliveries: confirmed and delivered, no longer cancellable.
  for (let n = 7; n <= 26; n += 1) {
    const customer = ['customer-1', 'customer-2', 'customer-6'][n % 3];
    list.push(order(n, customer, -(n - 5), 'CONFIRMED', n % 2 ? 'SUBSCRIPTION' : 'CHECKOUT', [[(n % 5) + 1, (n % 3) + 1]]));
  }
  return list;
}

export let mockOrders: MockOrder[] = seedOrders();

/** Confirmed, and the delivery day (India time; local time here) hasn't
 * passed — the order service's admin cancel rule. */
export function withAdminFields(o: MockOrder): AdminOrder {
  return { ...o, cancellableUntil: null, adminCanCancel: o.status === 'CONFIRMED' && o.deliveryDate >= isoDay(0) };
}

let ledgerCounter = 0;
export let walletLedger: WalletLedgerEntry[] = [];
const balances = new Map<string, number>();

export function appendLedger(userId: string, type: LedgerType, amountPaise: number, ref: string, description: string, createdAt: string) {
  const balance = (balances.get(userId) ?? 0) + amountPaise;
  balances.set(userId, balance);
  ledgerCounter += 1;
  walletLedger.push({
    id: `led_${ledgerCounter}`,
    userId,
    type,
    amountPaise,
    balanceAfterPaise: balance,
    ref,
    description,
    createdAt,
  });
}

export let mockPayments: (AdminPayment & { events: PaymentEventSummary[] })[] = [];

function seedWalletAndPayments() {
  walletLedger = [];
  ledgerCounter = 0;
  balances.clear();
  mockPayments = [];
  customerAccounts.slice(0, 4).forEach((c, i) => {
    const sub = customerSub(c.id);
    appendLedger(sub, 'OPENING', 0, `opening:wal_${c.id}`, 'Wallet created', at(-40 + i));
    const paymentId = `pay_${String(i + 1).padStart(4, '0')}`;
    const amount = 200000 + i * 50000;
    mockPayments.push({
      paymentId,
      purpose: 'WALLET_RECHARGE',
      status: 'CONFIRMED',
      amountPaise: amount,
      currency: 'INR',
      method: i % 2 ? 'CARD' : 'UPI',
      razorpayOrderId: `order_RZP${i + 1}`,
      razorpayPaymentId: `pay_RZP${i + 1}`,
      failureReason: null,
      userId: sub,
      failureCode: null,
      capturedAt: at(-39 + i),
      createdAt: at(-39 + i),
      updatedAt: at(-39 + i),
      events: [
        { source: 'CLIENT_CONFIRM', receivedAt: at(-39 + i) },
        { source: 'WEBHOOK', receivedAt: at(-39 + i) },
      ],
    });
    appendLedger(sub, 'RECHARGE', amount, `payment:${paymentId}`, 'Wallet recharge', at(-39 + i));
  });
  mockPayments.push({
    paymentId: 'pay_0005',
    purpose: 'WALLET_RECHARGE',
    status: 'FAILED',
    amountPaise: 100000,
    currency: 'INR',
    method: 'UPI',
    razorpayOrderId: 'order_RZP5',
    razorpayPaymentId: 'pay_RZP5',
    failureReason: 'Payment declined by the bank',
    userId: customerSub('customer-3'),
    failureCode: 'BAD_REQUEST_ERROR',
    capturedAt: null,
    createdAt: at(-2),
    updatedAt: at(-2),
    events: [{ source: 'WEBHOOK', receivedAt: at(-2) }],
  });
  mockPayments.push({
    paymentId: 'pay_0006',
    purpose: 'WALLET_RECHARGE',
    status: 'CREATED',
    amountPaise: 50000,
    currency: 'INR',
    method: null,
    razorpayOrderId: 'order_RZP6',
    razorpayPaymentId: null,
    failureReason: null,
    userId: customerSub('customer-1'),
    failureCode: null,
    capturedAt: null,
    createdAt: at(0, 7),
    updatedAt: at(0, 7),
    events: [],
  });
  // Order payments, oldest first so balances run forward.
  [...mockOrders]
    .filter((o) => o.confirmedAt && balances.has(o.userId))
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .forEach((o) => appendLedger(o.userId, 'ORDER_DEBIT', -o.amountPaise, `order:${o.orderId}`, 'Order payment', o.createdAt!));
  const refunded = mockOrders.find((o) => o.orderId === 'ord_0006')!;
  appendLedger(refunded.userId, 'REFUND', refunded.amountPaise, `refund:${refunded.orderId}`, 'Order cancelled', refunded.refundedAt!);
}

seedWalletAndPayments();

/** Back to the seeded data (tests). */
export function resetOrdersDb() {
  mockOrders = seedOrders();
  seedWalletAndPayments();
}
