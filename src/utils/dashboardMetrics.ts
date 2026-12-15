import { AdminPayment, InventoryItem } from '../api/types';

/** The services count days in India time (IST), whatever the admin's own
 * time zone, so "today" on the dashboard is the IST calendar day. */
const IST_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** YYYY-MM-DD of `date` in IST. */
export function istDay(date: Date): string {
  return IST_DAY.format(date);
}

/** YYYY-MM-DD in IST, `daysBack` days before `now` (0 = today). */
export function istDaysAgo(daysBack: number, now: Date = new Date()): string {
  return istDay(new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000));
}

export interface StockAlert {
  item: InventoryItem;
  kind: 'OUT' | 'LOW';
}

/** Products that need restocking: out of stock (nothing available to sell,
 * whether by stock or the selling switch) or below their low-stock
 * threshold — the same `available < lowStockThreshold` rule the inventory
 * service uses for its low-stock event. Out of stock first, then lowest
 * available first. */
export function stockAlerts(items: InventoryItem[]): StockAlert[] {
  const alerts: StockAlert[] = [];
  for (const item of items) {
    if (item.stockState === 'OUT_OF_STOCK' || item.available <= 0) {
      alerts.push({ item, kind: 'OUT' });
    } else if (item.available < item.lowStockThreshold) {
      alerts.push({ item, kind: 'LOW' });
    }
  }
  return alerts.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'OUT' ? -1 : 1;
    return a.item.available - b.item.available;
  });
}

export interface PaymentTotals {
  todayPaise: number;
  todayCount: number;
  periodPaise: number;
  periodCount: number;
}

/** Sums confirmed payments for the whole list and for those made on
 * `today` (IST, by createdAt — the date the payments list filters on). */
export function paymentTotals(payments: AdminPayment[], today: string): PaymentTotals {
  const totals: PaymentTotals = { todayPaise: 0, todayCount: 0, periodPaise: 0, periodCount: 0 };
  for (const p of payments) {
    if (p.status !== 'CONFIRMED') continue;
    totals.periodPaise += p.amountPaise;
    totals.periodCount += 1;
    if (p.createdAt && istDay(new Date(p.createdAt)) === today) {
      totals.todayPaise += p.amountPaise;
      totals.todayCount += 1;
    }
  }
  return totals;
}

export interface DayTotal {
  /** YYYY-MM-DD, IST. */
  day: string;
  paise: number;
  count: number;
}

/** Confirmed payments added up per IST day (by createdAt), one entry for
 * each of `days` in that order, zero where there were none. */
export function dailyPaymentTotals(payments: AdminPayment[], days: string[]): DayTotal[] {
  const byDay = new Map(days.map((day) => [day, { day, paise: 0, count: 0 }]));
  for (const p of payments) {
    if (p.status !== 'CONFIRMED' || !p.createdAt) continue;
    const entry = byDay.get(istDay(new Date(p.createdAt)));
    if (entry) {
      entry.paise += p.amountPaise;
      entry.count += 1;
    }
  }
  return days.map((day) => byDay.get(day)!);
}
