import { useQueries, useQuery } from '@tanstack/react-query';
import { catalogApi, customerAccountsApi, inventoryApi, ordersApi, paymentsAdminApi } from '../../api/client';
import { AdminPayment, CustomerStatus, OrderStatus } from '../../api/types';
import { dailyPaymentTotals, istDaysAgo, paymentTotals, stockAlerts } from '../../utils/dashboardMetrics';

/** Dashboard figures refresh on their own while the page is open. */
const REFRESH_MS = 60_000;
const LIVE = { staleTime: 30_000, refetchInterval: REFRESH_MS } as const;

function combineCounts<K extends string>(keys: readonly K[]) {
  return (results: { data?: number; isPending: boolean; isError: boolean; refetch: () => unknown }[]) => ({
    counts: Object.fromEntries(keys.map((k, i) => [k, results[i].data])) as Record<K, number | undefined>,
    isPending: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    refetch: () => results.filter((r) => r.isError).forEach((r) => void r.refetch()),
  });
}

// ---- Orders: today's deliveries by status ----

export const ORDER_WIDGET_STATUSES = ['CONFIRMED', 'NEEDS_ATTENTION', 'PAYMENT_FAILED', 'FAILED', 'CANCELLED'] as const satisfies readonly OrderStatus[];
const ORDER_KEYS = ['ALL', ...ORDER_WIDGET_STATUSES] as const;
export type OrderCountKey = (typeof ORDER_KEYS)[number];
const combineOrderCounts = combineCounts(ORDER_KEYS);

/** How many orders are due for delivery on `day`, in all and per status.
 * Each count is one request for a single row, reading only `total`. */
export function useOrderCounts(day: string) {
  return useQueries({
    queries: ORDER_KEYS.map((key) => ({
      queryKey: ['dashboard', 'orders', day, key],
      queryFn: () =>
        ordersApi
          .list({
            status: key === 'ALL' ? undefined : key,
            deliveryFrom: day,
            deliveryTo: day,
            // Offline sales aren't deliveries (MA-166 FR-8).
            excludeSource: 'OFFLINE',
            page: 1,
            pageSize: 1,
          })
          .then((d) => d.total),
      ...LIVE,
    })),
    combine: combineOrderCounts,
  });
}

// ---- Payments: confirmed wallet recharges ----

export const PAYMENT_PERIOD_DAYS = 7;
const PAYMENT_PAGE_SIZE = 100; // the payment service's max
const PAYMENT_MAX_PAGES = 20;

/** Every confirmed payment in [from, to], up to PAYMENT_MAX_PAGES pages;
 * `complete` is false when there were more than that. */
async function fetchConfirmedPayments(from: string, to: string) {
  const items: AdminPayment[] = [];
  for (let page = 1; page <= PAYMENT_MAX_PAGES; page += 1) {
    const result = await paymentsAdminApi.list({ status: 'CONFIRMED', from, to, page, pageSize: PAYMENT_PAGE_SIZE });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) return { items, complete: true };
  }
  return { items, complete: false };
}

export function usePaymentSummary(today: string) {
  const noonToday = new Date(`${today}T12:00:00+05:30`);
  // Oldest first, ending today.
  const days = Array.from({ length: PAYMENT_PERIOD_DAYS }, (_, i) => istDaysAgo(PAYMENT_PERIOD_DAYS - 1 - i, noonToday));
  const from = days[0];
  const confirmed = useQuery({
    queryKey: ['dashboard', 'payments', 'confirmed', from, today],
    queryFn: () => fetchConfirmedPayments(from, today),
    select: (d) => ({ ...paymentTotals(d.items, today), daily: dailyPaymentTotals(d.items, days), complete: d.complete }),
    ...LIVE,
  });
  const failedToday = useQuery({
    queryKey: ['dashboard', 'payments', 'failed', today],
    queryFn: () =>
      paymentsAdminApi.list({ status: 'FAILED', from: today, to: today, page: 1, pageSize: 1 }).then((d) => d.total),
    ...LIVE,
  });
  return {
    totals: confirmed.data,
    failedToday: failedToday.data,
    from,
    isPending: confirmed.isPending || failedToday.isPending,
    isError: confirmed.isError || failedToday.isError,
    refetch: () => {
      if (confirmed.isError) void confirmed.refetch();
      if (failedToday.isError) void failedToday.refetch();
    },
  };
}

// ---- Inventory: products to restock ----

const INVENTORY_PAGE_SIZE = 500; // the inventory service's max

export function useStockAlerts() {
  return useQuery({
    queryKey: ['dashboard', 'inventory'],
    queryFn: () => inventoryApi.list('All', INVENTORY_PAGE_SIZE),
    select: (d) => ({ alerts: stockAlerts(d.items), checked: d.items.length, total: d.total }),
    ...LIVE,
  });
}

/** Most products the dashboard looks up names for (one request each). */
export const MAX_NAME_LOOKUPS = 25;

/** Product id -> catalog name, for up to MAX_NAME_LOOKUPS ids. Uses the
 * catalog's single-product lookup, which any signed-in admin may call (the
 * admin product list needs the Catalog page, which inventory staff may not
 * have). An id still loading, or unknown to the catalog, is left out —
 * show the id instead. Names rarely change, so they're cached for a while. */
export function useProductNames(productIds: string[]): Record<string, string> {
  const ids = productIds.slice(0, MAX_NAME_LOOKUPS);
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ['catalog', 'product-name', id],
      queryFn: () => catalogApi.getProduct(id).then((p) => p.name),
      staleTime: 10 * 60_000,
      retry: false,
    })),
    combine: (results) =>
      Object.fromEntries(
        results.flatMap((r, i) => (r.data ? [[ids[i], r.data] as const] : [])),
      ) as Record<string, string>,
  });
}

// ---- Customers: accounts by status ----

export const CUSTOMER_STATUSES = ['Active', 'Suspended', 'Deactivated'] as const satisfies readonly CustomerStatus[];
const combineCustomerCounts = combineCounts(CUSTOMER_STATUSES);

export function useCustomerCounts() {
  return useQueries({
    queries: CUSTOMER_STATUSES.map((status) => ({
      queryKey: ['dashboard', 'customers', status],
      queryFn: () => customerAccountsApi.list({ status, pageSize: 1 }).then((d) => d.total),
      ...LIVE,
    })),
    combine: combineCustomerCounts,
  });
}
