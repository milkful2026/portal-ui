import { http, HttpResponse } from 'msw';
import { AdminPayment, OrderErrorCode, PageKey, WalletLedgerEntry } from '../api/types';
import { customerAccounts } from './db';
import { appendLedger, customerSub, isoDay, mockOrders, mockPayments, walletLedger, withAdminFields } from './ordersDb';
import { adminView, offlineSalesHandlers, OfflineMockOrder } from './offlineSalesHandlers';

type PageGuard = (request: Request, page: PageKey, forbiddenCode: string) => Response | null;

function ok<T>(data: T, status = 200) {
  return HttpResponse.json({ requestId: crypto.randomUUID(), status: 'success', data }, { status });
}

function fail(errorCode: string, message: string, status: number) {
  return HttpResponse.json(
    { requestId: crypto.randomUUID(), status: 'error', data: { errorCode, message } },
    { status },
  );
}

/** page/pageSize as the services read them (1-100 per page). */
function paging(url: URL): { page: number; pageSize: number } | Response {
  const page = Number(url.searchParams.get('page') ?? 1);
  const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return fail('VALIDATION_ERROR', 'page must be 1 or more and pageSize 1-100', 400);
  }
  return { page, pageSize };
}

function pageOf<T>(rows: T[], page: number, pageSize: number) {
  return { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
}

/** createdAt within [from, to] (whole local days). */
function inDays(createdAt: string | null, from: string | null, to: string | null): boolean {
  if (!createdAt) return !from && !to;
  const d = new Date(createdAt);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return (!from || day >= from) && (!to || day <= to);
}

/** Who made the request (this mock's own unsigned JWT `sub`). */
/** Like the Wallet service: "createdAt" sorts by entry id (time order);
 * other columns break ties on id, in the same direction. */
function walletOrder(sortBy: string, sortDir: string) {
  const sign = sortDir === 'asc' ? 1 : -1;
  const idOf = (e: WalletLedgerEntry) => Number(e.id.slice(4));
  const valueOf = (e: WalletLedgerEntry): string | number =>
    sortBy === 'type' ? e.type : sortBy === 'amountPaise' ? e.amountPaise : sortBy === 'balanceAfterPaise' ? e.balanceAfterPaise : 0;
  return (a: WalletLedgerEntry, b: WalletLedgerEntry) => {
    const x = valueOf(a);
    const y = valueOf(b);
    const byColumn = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return sign * (byColumn || idOf(a) - idOf(b));
  };
}

/** Like the Payment service: ties break on createdAt then id, in the same
 * direction; a payment with no method sorts last either way. */
function paymentOrder(sortBy: string, sortDir: string) {
  const sign = sortDir === 'asc' ? 1 : -1;
  const valueOf = (p: AdminPayment): string | number | null =>
    sortBy === 'method' ? p.method : sortBy === 'amountPaise' ? p.amountPaise : sortBy === 'status' ? p.status : 0;
  return (a: AdminPayment, b: AdminPayment) => {
    const x = valueOf(a);
    const y = valueOf(b);
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
    } else {
      const byColumn = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      if (byColumn) return sign * byColumn;
    }
    return sign * ((a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.paymentId.localeCompare(b.paymentId));
  };
}

function callerId(request: Request): string | null {
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

function summary(c: (typeof customerAccounts)[number]) {
  return {
    id: c.id,
    cognitoSub: customerSub(c.id),
    name: c.name,
    mobile: c.mobile,
    status: c.status,
    accountType: c.accountType,
  };
}

/** Orders, Transactions and the customer lookup they use. `requirePage`
 * is handlers.ts's stand-in for the admin authorizer. The lookup must be
 * registered before `/v1/admin/customers/:id`, which would match it too. */
export function ordersHandlers(requirePage: PageGuard) {
  return [
    http.get('/v1/admin/customers/lookup', ({ request }) => {
      const denied =
        requirePage(request, 'customer_accounts', 'FORBIDDEN') &&
        requirePage(request, 'orders', 'FORBIDDEN') &&
        requirePage(request, 'transactions', 'FORBIDDEN');
      if (denied) return denied;
      const url = new URL(request.url);
      // Name or mobile search, optionally by account type and status (MA-165).
      const search = url.searchParams.get('search');
      if (search !== null) {
        const term = search.trim().toLowerCase();
        if (term.length < 2) return fail('VALIDATION_ERROR', 'Search needs at least 2 characters', 400);
        const accountType = url.searchParams.get('accountType');
        const status = url.searchParams.get('status');
        const digits = term.replace(/\D/g, '');
        const items = customerAccounts
          .filter(
            (c) =>
              (c.name.toLowerCase().includes(term) || (digits.length >= 2 && c.mobile.replace(/\D/g, '').includes(digits))) &&
              (!accountType || c.accountType === accountType) &&
              (!status || c.status === status),
          )
          .slice(0, Number(url.searchParams.get('limit') ?? 20))
          .map(summary);
        return ok({ items });
      }
      const mobile = url.searchParams.get('mobile');
      if (mobile !== null) {
        let digits = mobile.replace(/\D/g, '');
        if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
        if (digits.length !== 10) return fail('VALIDATION_ERROR', 'Enter a 10-digit mobile number', 400);
        const match = customerAccounts.find((c) => c.mobile.replace(/\D/g, '').endsWith(digits));
        return ok({ items: match ? [summary(match)] : [] });
      }
      const subs = new Set((url.searchParams.get('subs') ?? '').split(',').filter(Boolean));
      if (subs.size > 100) return fail('VALIDATION_ERROR', 'Look up at most 100 customers at a time', 400);
      return ok({ items: customerAccounts.filter((c) => subs.has(customerSub(c.id))).map(summary) });
    }),

    http.get('/v1/admin/orders', ({ request }) => {
      const denied = requirePage(request, 'orders', OrderErrorCode.FORBIDDEN);
      if (denied) return denied;
      const url = new URL(request.url);
      const paged = paging(url);
      if (paged instanceof Response) return paged;
      const q = url.searchParams;
      const orderId = q.get('orderId')?.toLowerCase();
      const excluded = new Set((q.get('excludeSource') ?? '').split(',').filter(Boolean));
      const paymentStatus = q.get('paymentStatus');
      const matching = (mockOrders as OfflineMockOrder[])
        .filter(
          (o) =>
            (!q.get('status') || o.status === q.get('status')) &&
            (!q.get('source') || o.source === q.get('source')) &&
            !excluded.has(o.source) &&
            (!paymentStatus || o.offline?.paymentStatus === paymentStatus) &&
            (!q.get('userId') || o.userId === q.get('userId')) &&
            (!orderId || o.orderId.toLowerCase().includes(orderId)) &&
            (!q.get('deliveryFrom') || o.deliveryDate >= q.get('deliveryFrom')!) &&
            (!q.get('deliveryTo') || o.deliveryDate <= q.get('deliveryTo')!),
        )
        .sort((a, b) => b.orderId.localeCompare(a.orderId));
      const rows = matching.map((o) => adminView(o, false));
      const page = pageOf(rows, paged.page, paged.pageSize);
      return ok(
        paymentStatus ? { ...page, totalAmountPaise: matching.reduce((sum, o) => sum + o.amountPaise, 0) } : page,
      );
    }),

    http.get('/v1/admin/orders/:orderId', ({ request, params }) => {
      const denied = requirePage(request, 'orders', OrderErrorCode.FORBIDDEN);
      if (denied) return denied;
      const found = mockOrders.find((o) => o.orderId === params.orderId);
      if (!found) return fail(OrderErrorCode.ORDER_NOT_FOUND, `No order '${params.orderId as string}'`, 404);
      return ok(adminView(found));
    }),

    ...offlineSalesHandlers(requirePage),

    http.post('/v1/admin/orders/:orderId/cancel', async ({ request, params }) => {
      const denied = requirePage(request, 'orders', OrderErrorCode.FORBIDDEN);
      if (denied) return denied;
      const found = mockOrders.find((o) => o.orderId === params.orderId);
      if (!found) return fail(OrderErrorCode.ORDER_NOT_FOUND, `No order '${params.orderId as string}'`, 404);
      if (found.source === 'OFFLINE') {
        return fail('USE_OFFLINE_CANCEL', 'Cancel an offline sale from its own cancel action', 409);
      }
      const body = (await request.json().catch(() => null)) as { reason?: string } | null;
      const reason = (body?.reason ?? '').trim();
      if (!reason) return fail(OrderErrorCode.VALIDATION_ERROR, 'A reason is required', 400);
      if (reason.length > 500) return fail(OrderErrorCode.VALIDATION_ERROR, 'reason must be at most 500 characters', 400);
      if (found.cancelledBy === 'ADMIN') return ok(withAdminFields(found)); // a repeat is a replay
      if (found.status !== 'CONFIRMED') {
        return fail(OrderErrorCode.ORDER_NOT_CANCELLABLE, 'Only a confirmed order can be cancelled', 409);
      }
      if (found.deliveryDate < isoDay(0)) {
        return fail(OrderErrorCode.ORDER_NOT_CANCELLABLE, "This order's delivery date has passed", 409);
      }
      const now = new Date().toISOString();
      const charged = found.source === 'SUBSCRIPTION' || found.chargeState === 'CHARGED';
      Object.assign(found, {
        status: 'CANCELLED',
        failureReason: 'ADMIN_CANCELLED',
        cancelledAt: now,
        cancelledBy: 'ADMIN',
        cancelledByAdminId: callerId(request),
        adminCancelNote: reason,
        refundState: charged ? 'REFUNDED' : 'NOT_REQUIRED',
        refundedAt: charged ? now : null,
      });
      if (charged) appendLedger(found.userId, 'REFUND', found.amountPaise, `refund:${found.orderId}`, 'Order cancelled', now);
      return ok(withAdminFields(found));
    }),

    http.get('/v1/admin/wallet/transactions', ({ request }) => {
      const denied = requirePage(request, 'transactions', 'FORBIDDEN');
      if (denied) return denied;
      const url = new URL(request.url);
      const paged = paging(url);
      if (paged instanceof Response) return paged;
      const q = url.searchParams;
      const types = new Set((q.get('types') ?? '').split(',').filter(Boolean));
      const rows = walletLedger
        .filter(
          (e) =>
            (types.size === 0 || types.has(e.type)) &&
            (!q.get('userId') || e.userId === q.get('userId')) &&
            inDays(e.createdAt, q.get('from'), q.get('to')),
        )
        .sort(walletOrder(q.get('sortBy') ?? 'createdAt', q.get('sortDir') ?? 'desc'));
      return ok(pageOf(rows, paged.page, paged.pageSize));
    }),

    http.get('/v1/admin/payments', ({ request }) => {
      const denied = requirePage(request, 'transactions', 'FORBIDDEN');
      if (denied) return denied;
      const url = new URL(request.url);
      const paged = paging(url);
      if (paged instanceof Response) return paged;
      const q = url.searchParams;
      const rows = mockPayments
        .filter(
          (p) =>
            (!q.get('status') || p.status === q.get('status')) &&
            (!q.get('purpose') || p.purpose === q.get('purpose')) &&
            (!q.get('userId') || p.userId === q.get('userId')) &&
            inDays(p.createdAt, q.get('from'), q.get('to')),
        )
        .sort(paymentOrder(q.get('sortBy') ?? 'createdAt', q.get('sortDir') ?? 'desc'))
        .map((p) => {
          const { events, ...payment } = p; // the list has no events; the detail does
          void events;
          return payment;
        });
      return ok(pageOf(rows, paged.page, paged.pageSize));
    }),

    http.get('/v1/admin/payments/:paymentId', ({ request, params }) => {
      const denied = requirePage(request, 'transactions', 'FORBIDDEN');
      if (denied) return denied;
      const found = mockPayments.find((p) => p.paymentId === params.paymentId);
      if (!found) return fail('PAYMENT_NOT_FOUND', 'Payment not found', 404);
      return ok(found);
    }),
  ];
}
