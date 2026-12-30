/** The order a wallet ledger entry belongs to, read from its `ref`:
 * `order:<orderId>` (order payment) or `refund:<orderId>[:<refundId>]`
 * (order refund). Any other entry (recharge, opening, cashback, …) has
 * no order, so null. */
export function orderIdFromLedgerRef(ref: string | null): string | null {
  if (!ref) return null;
  const [kind, orderId] = ref.split(':');
  if ((kind === 'order' || kind === 'refund') && orderId) return orderId;
  return null;
}
