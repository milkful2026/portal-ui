import {
  ApiError,
  OfflinePaymentMethod,
  OfflinePaymentStatus,
  OfflineSaleChange,
  OfflineSnapshot,
} from '../api/types';
import { formatPaise } from './money';

/** Offline sales (MA-166): the same rules the order service checks
 * (MA-163 FR-1), so most mistakes are caught before saving. */

export const MAX_LINES = 50;
export const MAX_QUANTITY = 100_000;
export const MAX_PRICE_RUPEES = 1_000_000; // ₹10,00,000
export const REFERENCE_MAX = 64;
export const REASON_MIN = 3;
export const REASON_MAX = 500;

export const PAYMENT_METHOD_LABELS: Record<OfflinePaymentMethod, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank transfer',
  CHEQUE: 'Cheque',
  CREDIT: 'Credit',
};

export const OFFLINE_PAYMENT_STATUS_LABELS: Record<OfflinePaymentStatus, string> = {
  PAID: 'Paid',
  UNPAID: 'Unpaid',
};

/** A 503 or a lost connection: nothing was saved, and the form keeps its
 * values so the admin can try again with the same key. */
export function isUnavailable(error: unknown): boolean {
  return !(error instanceof ApiError) || error.httpStatus === 0 || error.httpStatus >= 500;
}

/** UPI, bank transfer and cheque need a reference; cash and credit don't. */
export function referenceRequired(method: OfflinePaymentMethod | ''): boolean {
  return method === 'UPI' || method === 'BANK_TRANSFER' || method === 'CHEQUE';
}

export function validateReference(method: OfflinePaymentMethod | '', reference: string): string | null {
  const value = reference.trim();
  if (!value) return referenceRequired(method) ? 'Enter the payment reference' : null;
  if (value.length > REFERENCE_MAX) return `Keep the reference under ${REFERENCE_MAX + 1} characters`;
  if (!/^[\x20-\x7E]+$/.test(value)) return 'Use only letters, digits and symbols';
  return null;
}

/** "12.5" -> 1250 paise; null when it isn't a valid price (at most 2
 * decimals, 0 to ₹10,00,000). Rounds to whole paise. */
export function rupeesToPaise(text: string): number | null {
  const value = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const rupees = Number(value);
  if (!Number.isFinite(rupees) || rupees > MAX_PRICE_RUPEES) return null;
  return Math.round(rupees * 100);
}

/** 1250 -> "12.50", for prefilling a price field. */
export function paiseToRupeesText(paise: number): string {
  return (paise / 100).toFixed(2);
}

export function validatePrice(text: string): string | null {
  if (!text.trim()) return 'Enter a price';
  return rupeesToPaise(text) === null ? 'Enter a price from 0 to ₹10,00,000, up to 2 decimals' : null;
}

export function validateQuantity(text: string): string | null {
  if (!text.trim()) return 'Enter a quantity';
  if (!/^\d+$/.test(text.trim())) return 'Use a whole number';
  const n = Number(text.trim());
  return n >= 1 && n <= MAX_QUANTITY ? null : `Use a number from 1 to ${MAX_QUANTITY.toLocaleString('en-IN')}`;
}

export function validateReason(text: string): string | null {
  const value = text.trim();
  if (value.length < REASON_MIN) return 'Enter a reason (at least 3 characters)';
  if (value.length > REASON_MAX) return `Keep the reason under ${REASON_MAX + 1} characters`;
  return null;
}

/** Today's date in India (YYYY-MM-DD), whatever the browser's time zone. */
export function istToday(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + (5 * 60 + 30) * 60_000);
  return ist.toISOString().slice(0, 10);
}

export function validateSaleDate(value: string, today: string = istToday()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Enter the sale date';
  return value > today ? "Sale date can't be in the future" : null;
}

const ACTION_LABELS: Record<OfflineSaleChange['action'], string> = {
  EDIT: 'Edited',
  CANCEL: 'Cancelled',
  PAID: 'Marked paid',
  UNPAID: 'Marked unpaid',
};

export function changeActionLabel(action: OfflineSaleChange['action']): string {
  return ACTION_LABELS[action];
}

function payment(s: OfflineSnapshot): string {
  const method = s.paymentMethod ? PAYMENT_METHOD_LABELS[s.paymentMethod] : '—';
  return s.paymentReference ? `${method} (ref ${s.paymentReference})` : method;
}

/** What a history row changed, in short lines: "Qty Set Curd: 50 → 40",
 * "Payment: Cash → UPI (ref 4182)", "Added Cow Milk × 2". */
export function summarizeChange(change: OfflineSaleChange, productName: (id: string) => string): string[] {
  const { before, after } = change;
  if (change.action === 'PAID') {
    const via = after.settledVia ? PAYMENT_METHOD_LABELS[after.settledVia] : '—';
    return [`Paid on ${after.settledOn ?? '—'} via ${via}${after.settledReference ? `, ref ${after.settledReference}` : ''}`];
  }
  if (change.action === 'UNPAID') return ['Payment status: Paid → Unpaid'];
  if (change.action === 'CANCEL') return ['Sale cancelled; stock returned'];

  const lines: string[] = [];
  if (before.saleDate !== after.saleDate) lines.push(`Sale date: ${before.saleDate} → ${after.saleDate}`);
  if (before.soldByAdminId !== after.soldByAdminId) lines.push('Sold by changed');
  if (before.paymentMethod !== after.paymentMethod || before.paymentReference !== after.paymentReference) {
    lines.push(`Payment: ${payment(before)} → ${payment(after)}`);
  }
  const old = new Map((before.lines ?? []).map((l) => [l.productId, l]));
  const now = new Map((after.lines ?? []).map((l) => [l.productId, l]));
  for (const [id, line] of now) {
    const prev = old.get(id);
    if (!prev) {
      lines.push(`Added ${productName(id)} × ${line.quantity}`);
      continue;
    }
    if (prev.quantity !== line.quantity) lines.push(`Qty ${productName(id)}: ${prev.quantity} → ${line.quantity}`);
    if (prev.unitPricePaise !== line.unitPricePaise) {
      lines.push(`Price ${productName(id)}: ${formatPaise(prev.unitPricePaise)} → ${formatPaise(line.unitPricePaise)}`);
    }
  }
  for (const [id, line] of old) {
    if (!now.has(id)) lines.push(`Removed ${productName(id)} × ${line.quantity}`);
  }
  return lines;
}
