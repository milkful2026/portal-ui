/**
 * MSW stand-in for the order service's offline sales (MA-163), so the
 * portal can record, edit, cancel and settle them in mock mode. Mirrors the
 * service's rules closely enough for the Playwright scenarios: Active B2B
 * customers only, reference required for UPI/bank transfer/cheque, no future
 * sale dates, short stock blocks the sale (mock stock: Set Curd has 5),
 * SuperAdmin-only corrections, revision checks and replayed keys.
 */
import { http, HttpResponse } from 'msw';
import {
  OfflinePaymentMethod,
  OfflineSaleChange,
  OfflineSaleDetail,
  OfflineSnapshot,
  PageKey,
  SUPER_ADMIN_ROLE,
} from '../api/types';
import { catalogProducts, customerAccounts, findById } from './db';
import { customerSub, mockOrders, MockOrder, withAdminFields } from './ordersDb';

type PageGuard = (request: Request, page: PageKey, forbiddenCode: string) => Response | null;

type Line = { productId: string; quantity: number; unitPricePaise: number };

const METHODS: OfflinePaymentMethod[] = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT'];
const NEEDS_REFERENCE = new Set<OfflinePaymentMethod>(['UPI', 'BANK_TRANSFER', 'CHEQUE']);

/** Mock stock for offline sales: Set Curd is short, everything else plenty. */
const DEFAULT_STOCK: Record<string, number> = { 'catalog-product-4': 5 };
let stock: Record<string, number> = { ...DEFAULT_STOCK };
const available = (productId: string) => stock[productId] ?? 1000;

/** Idempotency key (per admin) -> order id, or the request still recording it. */
let keys = new Map<string, string | Promise<string | null>>();
let counter = 0;

export function resetOfflineSales() {
  stock = { ...DEFAULT_STOCK };
  keys = new Map();
  counter = 0;
}

export type OfflineMockOrder = MockOrder & { offline?: OfflineSaleDetail };

function ok<T>(data: T, status = 200) {
  return HttpResponse.json({ requestId: crypto.randomUUID(), status: 'success', data }, { status });
}

function fail(errorCode: string, message: string, status: number, details: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { requestId: crypto.randomUUID(), status: 'error', data: { errorCode, message, ...details } },
    { status },
  );
}

function invalid(message: string, details: Record<string, unknown> = {}) {
  return fail('VALIDATION_ERROR', message, 400, details);
}

function caller(request: Request): { id: string; superAdmin: boolean } | null {
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const sub = (JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))) as { sub?: string }).sub;
    const admin = sub ? findById(sub) : undefined;
    return admin ? { id: admin.id, superAdmin: admin.roles.includes(SUPER_ADMIN_ROLE) } : null;
  } catch {
    return null;
  }
}

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

type Fields = {
  soldByAdminId: string;
  saleDate: string;
  paymentMethod: OfflinePaymentMethod;
  paymentReference: string | null;
  lines: Line[];
};

/** The service's field rules; a Response when something is wrong. */
function parseFields(body: Record<string, unknown>): Fields | Response {
  const soldBy = body.soldByAdminId;
  if (typeof soldBy !== 'string' || !findById(soldBy) || findById(soldBy)!.status !== 'Active') {
    return invalid('Sold by must be an active portal user', { reason: 'SOLD_BY_UNKNOWN' });
  }
  const saleDate = body.saleDate;
  if (typeof saleDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) {
    return invalid('A sale date is required', { fields: { saleDate: 'Enter the sale date' } });
  }
  if (saleDate > istToday()) {
    return invalid("The sale date can't be in the future", {
      reason: 'SALE_DATE_IN_FUTURE',
      fields: { saleDate: "Sale date can't be in the future" },
    });
  }
  const method = body.paymentMethod as OfflinePaymentMethod;
  if (!METHODS.includes(method)) return invalid('Choose a payment method', { fields: { paymentMethod: 'Required' } });
  const reference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
  if (!reference && NEEDS_REFERENCE.has(method)) {
    return invalid('A payment reference is required', {
      reason: 'REFERENCE_REQUIRED',
      fields: { paymentReference: 'Enter the payment reference' },
    });
  }
  const lines = body.lines as Line[];
  if (!Array.isArray(lines) || lines.length === 0) return invalid('Add at least one product');
  const seen = new Set<string>();
  for (const line of lines) {
    if (seen.has(line.productId)) return invalid('Each product can appear only once', { reason: 'DUPLICATE_PRODUCT' });
    seen.add(line.productId);
  }
  return { soldByAdminId: soldBy, saleDate, paymentMethod: method, paymentReference: reference || null, lines };
}

function inactiveProducts(lines: Line[], allowed: Set<string> = new Set()): string[] {
  return lines
    .map((l) => l.productId)
    .filter((id) => !allowed.has(id) && !catalogProducts.find((p) => p.id === id && p.isActive));
}

/** Moves stock for (productId, delta) pairs, all or nothing. */
function move(deltas: [string, number][]): Response | null {
  const short = deltas
    .filter(([id, delta]) => delta < 0 && available(id) + delta < 0)
    .map(([id, delta]) => ({ productId: id, requested: -delta, available: available(id) }));
  if (short.length) return fail('INSUFFICIENT_STOCK', 'Not enough stock', 409, { shortLines: short });
  deltas.forEach(([id, delta]) => {
    stock[id] = available(id) + delta;
  });
  return null;
}

function snapshot(o: OfflineMockOrder): OfflineSnapshot {
  const off = o.offline!;
  return {
    soldByAdminId: off.soldByAdminId,
    saleDate: o.deliveryDate,
    paymentMethod: off.paymentMethod,
    paymentReference: off.paymentReference,
    paymentStatus: off.paymentStatus,
    totalBeforeGstPaise: off.totalBeforeGstPaise,
    lines: off.lines.map(({ productId, quantity, unitPricePaise }) => ({ productId, quantity, unitPricePaise })),
  };
}

function paymentSnapshot(o: OfflineMockOrder): OfflineSnapshot {
  const s = o.offline!.settlement;
  return {
    paymentStatus: o.offline!.paymentStatus,
    settledVia: s?.receivedVia ?? null,
    settledReference: s?.reference ?? null,
    settledOn: s?.paidOn ?? null,
  };
}

function applyLines(o: OfflineMockOrder, lines: Line[]) {
  const priced = lines.map((l, i) => ({ lineNo: i + 1, ...l, lineTotalPaise: l.quantity * l.unitPricePaise }));
  const total = priced.reduce((sum, l) => sum + l.lineTotalPaise, 0);
  o.items = lines.map(({ productId, quantity }) => ({ productId, quantity }));
  o.amountPaise = total;
  o.offline!.lines = priced;
  o.offline!.totalBeforeGstPaise = total;
}

function addChange(o: OfflineMockOrder, change: Omit<OfflineSaleChange, 'revision' | 'changedAt'>) {
  o.offline!.revision += 1;
  o.offline!.changes.push({ ...change, revision: o.offline!.revision, changedAt: new Date().toISOString() });
}

/** The admin view of an order, with the offline fields the service adds. */
export function adminView(o: OfflineMockOrder, detail = true) {
  const base = withAdminFields(o);
  if (!o.offline) return base;
  const { offline, ...rest } = { ...base, offline: o.offline };
  return {
    ...rest,
    adminCanCancel: false,
    soldByAdminId: offline.soldByAdminId,
    paymentMethod: offline.paymentMethod,
    paymentStatus: offline.paymentStatus,
    ...(detail ? { offline } : {}),
  };
}

function findOffline(id: string): OfflineMockOrder | undefined {
  const found = mockOrders.find((o) => o.orderId === id) as OfflineMockOrder | undefined;
  return found?.offline ? found : undefined;
}

/** Shared checks for edit/cancel/mark-*: found, open, at the expected revision. */
function guardOpen(o: OfflineMockOrder | undefined, expected: unknown): Response | null {
  if (!o) return fail('ORDER_NOT_FOUND', 'No such offline sale', 404);
  if (o.status === 'CANCELLED') return fail('ORDER_CANCELLED', 'This sale has been cancelled', 409);
  if (expected !== o.offline!.revision) {
    return fail('REVISION_CONFLICT', 'This sale was changed by someone else', 409, { currentRevision: o.offline!.revision });
  }
  return null;
}

function reasonOf(body: Record<string, unknown>): string | Response {
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 500) return invalid('A reason of 3-500 characters is required', { fields: { reason: 'Required' } });
  return reason;
}

/** Validates and stores a new sale; a 201 with it, or the error response. */
async function recordSale(request: Request, adminId: string): Promise<Response> {
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const customer = customerAccounts.find((c) => customerSub(c.id) === body.customerSub);
  if (!customer || customer.accountType !== 'B2B' || customer.status !== 'Active') {
    return invalid('The customer must be an active B2B customer', { reason: 'CUSTOMER_NOT_ELIGIBLE' });
  }
  const fields = parseFields(body);
  if (fields instanceof Response) return fields;
  const inactive = inactiveProducts(fields.lines);
  if (inactive.length) return invalid('Some products are not available', { reason: 'PRODUCT_UNAVAILABLE', productIds: inactive });
  const short = move(fields.lines.map((l) => [l.productId, -l.quantity]));
  if (short) return short;

  counter += 1;
  const now = new Date().toISOString();
  const order: OfflineMockOrder = {
    orderId: `ord_off_${String(counter).padStart(4, '0')}`,
    source: 'OFFLINE',
    checkoutId: null,
    items: [],
    subscriptionId: null,
    productId: null,
    quantity: null,
    amountPaise: 0,
    deliveryDate: fields.saleDate,
    status: 'CONFIRMED',
    failureReason: null,
    createdAt: now,
    confirmedAt: now,
    cancelReason: null,
    cancelledAt: null,
    refundState: null,
    userId: customerSub(customer.id),
    chargeState: null,
    refundedAt: null,
    cancelledBy: null,
    cancelledByAdminId: null,
    adminCancelNote: null,
    offline: {
      soldByAdminId: fields.soldByAdminId,
      enteredByAdminId: adminId,
      paymentMethod: fields.paymentMethod,
      paymentReference: fields.paymentReference,
      paymentStatus: fields.paymentMethod === 'CREDIT' ? 'UNPAID' : 'PAID',
      settlement: null,
      revision: 1,
      totalBeforeGstPaise: 0,
      lines: [],
      changes: [],
    },
  };
  applyLines(order, fields.lines);
  mockOrders.push(order);
  return ok(adminView(order), 201);
}

export function offlineSalesHandlers(requirePage: PageGuard) {
  const guard = (request: Request, superAdmin = false): { id: string } | Response => {
    const denied = requirePage(request, 'orders', 'FORBIDDEN');
    if (denied) return denied;
    const who = caller(request);
    if (!who) return fail('UNAUTHENTICATED', 'Authentication required', 401);
    if (superAdmin && !who.superAdmin) return fail('FORBIDDEN', 'Only a SuperAdmin can make this change', 403);
    return who;
  };

  return [
    http.post('/v1/admin/orders/offline', async ({ request }) => {
      const who = guard(request);
      if (who instanceof Response) return who;
      const key = request.headers.get('Idempotency-Key') ?? '';
      if (key.length < 8) return invalid('An Idempotency-Key is required');
      const keyId = `${who.id}:${key}`;
      const known = keys.get(keyId);
      if (known !== undefined) {
        // Same key: wait for the first request, then return what it stored.
        const replayId = await known;
        if (replayId) return ok(adminView(findOffline(replayId)!));
      }
      let settle: (orderId: string | null) => void = () => {};
      keys.set(keyId, new Promise((resolve) => (settle = resolve)));
      const response = await recordSale(request, who.id);
      const stored = response.status === 201 ? ((await response.clone().json()) as { data: { orderId: string } }).data.orderId : null;
      if (stored) keys.set(keyId, stored);
      else keys.delete(keyId);
      settle(stored);
      return response;
    }),


    http.put('/v1/admin/orders/:orderId/offline', async ({ request, params }) => {
      const who = guard(request, true);
      if (who instanceof Response) return who;
      const order = findOffline(params.orderId as string);
      const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
      const closed = guardOpen(order, body.expectedRevision);
      if (closed) return closed;
      const reason = reasonOf(body);
      if (reason instanceof Response) return reason;
      const fields = parseFields(body);
      if (fields instanceof Response) return fields;
      const o = order!;
      const before = snapshot(o);
      const old = new Map(o.offline!.lines.map((l) => [l.productId, l.quantity]));
      const inactive = inactiveProducts(fields.lines, new Set(old.keys()));
      if (inactive.length) return invalid('Some products are not available', { reason: 'PRODUCT_UNAVAILABLE', productIds: inactive });
      const next = new Map(fields.lines.map((l) => [l.productId, l.quantity]));
      const ids = [...new Set([...old.keys(), ...next.keys()])];
      const deltas = ids.map((id) => [id, (old.get(id) ?? 0) - (next.get(id) ?? 0)] as [string, number]).filter(([, d]) => d);
      const unchanged =
        JSON.stringify(before) ===
        JSON.stringify({
          ...before,
          soldByAdminId: fields.soldByAdminId,
          saleDate: fields.saleDate,
          paymentMethod: fields.paymentMethod,
          paymentReference: fields.paymentReference,
          lines: fields.lines.map(({ productId, quantity, unitPricePaise }) => ({ productId, quantity, unitPricePaise })),
        });
      if (unchanged) return invalid('Nothing has changed', { reason: 'NO_CHANGES' });
      const short = move(deltas);
      if (short) return short;

      if (fields.paymentMethod !== o.offline!.paymentMethod) {
        o.offline!.paymentStatus = fields.paymentMethod === 'CREDIT' ? 'UNPAID' : 'PAID';
        o.offline!.settlement = null;
      }
      Object.assign(o.offline!, {
        soldByAdminId: fields.soldByAdminId,
        paymentMethod: fields.paymentMethod,
        paymentReference: fields.paymentReference,
      });
      o.deliveryDate = fields.saleDate;
      applyLines(o, fields.lines);
      addChange(o, { action: 'EDIT', changedByAdminId: who.id, reason, before, after: snapshot(o) });
      return ok(adminView(o));
    }),

    http.post('/v1/admin/orders/:orderId/offline/cancel', async ({ request, params }) => {
      const who = guard(request, true);
      if (who instanceof Response) return who;
      const order = findOffline(params.orderId as string);
      const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
      const closed = guardOpen(order, body.expectedRevision);
      if (closed) return closed;
      const reason = reasonOf(body);
      if (reason instanceof Response) return reason;
      const o = order!;
      move(o.offline!.lines.map((l) => [l.productId, l.quantity]));
      const before = snapshot(o);
      Object.assign(o, {
        status: 'CANCELLED',
        failureReason: 'ADMIN_CANCELLED',
        cancelledAt: new Date().toISOString(),
        cancelledBy: 'ADMIN',
        cancelledByAdminId: who.id,
        adminCancelNote: reason,
        refundState: 'NOT_REQUIRED',
      });
      addChange(o, { action: 'CANCEL', changedByAdminId: who.id, reason, before, after: { ...before, status: 'CANCELLED' } });
      return ok(adminView(o));
    }),

    http.post('/v1/admin/orders/:orderId/offline/mark-paid', async ({ request, params }) => {
      const who = guard(request);
      if (who instanceof Response) return who;
      const o = findOffline(params.orderId as string);
      if (!o) return fail('ORDER_NOT_FOUND', 'No such offline sale', 404);
      const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
      if (o.status === 'CANCELLED') return fail('ORDER_CANCELLED', 'This sale has been cancelled', 409);
      if (o.offline!.paymentStatus !== 'UNPAID') return fail('ALREADY_PAID', 'This sale is already paid', 409);
      const closed = guardOpen(o, body.expectedRevision);
      if (closed) return closed;
      const via = body.receivedVia as OfflinePaymentMethod;
      if (!METHODS.includes(via) || via === 'CREDIT') return invalid('Choose how the payment was received');
      const reference = typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
      if (!reference && NEEDS_REFERENCE.has(via)) return invalid('A payment reference is required', { reason: 'REFERENCE_REQUIRED' });
      const paidOn = body.paidOn as string;
      if (!paidOn || paidOn < o.deliveryDate || paidOn > istToday()) {
        return invalid('The payment date must be between the sale date and today', { reason: 'PAID_ON_OUT_OF_RANGE' });
      }
      const before = paymentSnapshot(o);
      o.offline!.paymentStatus = 'PAID';
      o.offline!.settlement = {
        receivedVia: via,
        reference: reference || null,
        paidOn,
        settledByAdminId: who.id,
        settledAt: new Date().toISOString(),
      };
      addChange(o, { action: 'PAID', changedByAdminId: who.id, reason: 'Marked as paid', before, after: paymentSnapshot(o) });
      return ok(adminView(o));
    }),

    http.post('/v1/admin/orders/:orderId/offline/mark-unpaid', async ({ request, params }) => {
      const who = guard(request, true);
      if (who instanceof Response) return who;
      const o = findOffline(params.orderId as string);
      if (!o) return fail('ORDER_NOT_FOUND', 'No such offline sale', 404);
      const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
      if (o.status === 'CANCELLED') return fail('ORDER_CANCELLED', 'This sale has been cancelled', 409);
      if (o.offline!.paymentMethod !== 'CREDIT' || o.offline!.paymentStatus !== 'PAID') {
        return fail('NOT_SETTLED_CREDIT', 'Only a Credit sale marked paid can be undone', 409);
      }
      const closed = guardOpen(o, body.expectedRevision);
      if (closed) return closed;
      const reason = reasonOf(body);
      if (reason instanceof Response) return reason;
      const before = paymentSnapshot(o);
      o.offline!.paymentStatus = 'UNPAID';
      o.offline!.settlement = null;
      addChange(o, { action: 'UNPAID', changedByAdminId: who.id, reason, before, after: paymentSnapshot(o) });
      return ok(adminView(o));
    }),
  ];
}
