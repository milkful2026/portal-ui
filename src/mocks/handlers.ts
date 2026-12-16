import { http, HttpResponse } from 'msw';
import {
  adminRoles,
  adminUsers,
  ASSIGNABLE_PAGE_OPTIONS,
  findRoleByName,
  nextRoleId,
  pagesForAdmin,
  resetAdminRoles,
  withUserCount,
  appendCatalogAuditEntry,
  appendCustomerHistory,
  appendProductAuditEntry,
  appendProductBatch,
  catalogCategories,
  catalogProducts,
  customerAccounts,
  findByEmail,
  findById,
  findCatalogCategory,
  findCatalogProduct,
  inventoryProductNames,
  findCustomerById,
  findInventoryRecord,
  getCatalogAuditLog,
  getCustomerAddresses,
  getCustomerProfileHistory,
  getCustomerHistory,
  getProductAuditLog,
  getProductBatches,
  inventoryRecords,
  MOCK_PASSWORD,
  MOCK_TOTP_CODE,
  nextBatchId,
  nextCustomerId,
  setCustomerAddresses,
  nextCatalogAuditId,
  nextCatalogCategoryId,
  nextCatalogProductId,
  nextId,
} from './db';
import { buildMockJwt } from './jwt';
import { ordersHandlers } from './ordersHandlers';
import { resolveCustomerTransition } from '../utils/customerTransitions';
import { isFutureDate } from '../utils/futureDate';
import { checkAdjustmentFloor, computeAvailable, computeStockState } from '../utils/inventoryAdjustment';
import {
  AdjustInventoryRequest,
  AdminErrorCode,
  AdminRoleDefinition,
  AdminUser,
  PageKey,
  CreateRoleRequest,
  UpdateRoleRequest,
  BulkCustomerAction,
  BulkCustomerStatusRequest,
  BulkCustomerStatusResultItem,
  CatalogErrorCode,
  CatalogProduct,
  CreateAdminUserRequest,
  CreateCatalogCategoryRequest,
  CreateCatalogProductRequest,
  CreateCustomerRequest,
  CustomerAccount,
  CustomerErrorCode,
  CustomerStatus,
  DeactivateCustomerRequest,
  InventoryErrorCode,
  InventoryItem,
  LoginRequest,
  ReactivateCustomerRequest,
  ReceiveStockRequest,
  StockBatch,
  SuspendCustomerRequest,
  TwoFactorVerifyRequest,
  UpdateAdminUserRequest,
  UpdateCatalogCategoryRequest,
  UpdateCatalogProductRequest,
} from '../api/types';
import { InventoryRecord } from './db';

function ok<T>(data: T, status = 200) {
  return HttpResponse.json({ requestId: crypto.randomUUID(), status: 'success', data }, { status });
}

function fail(errorCode: string, message: string, status: number) {
  return HttpResponse.json(
    { requestId: crypto.randomUUID(), status: 'error', data: { errorCode, message } },
    { status },
  );
}

/** Every /v1/admin/users* route sits behind the real admin authorizer
 * (admin_authorizer_handler.py), which denies with 401 UNAUTHENTICATED
 * when no Bearer token is present at all. This mock previously didn't
 * check for one on any of these routes — a code-review verification
 * agent caught that the resulting false-negative risk meant
 * admin-users-refresh.spec.ts (the regression test for a real missing-
 * Authorization-header race condition) could pass even with the race
 * reintroduced, since the mock would return 200 either way. Returns the
 * 401 response to send, or null if a token is present (this mock does
 * not decode/validate it further — that's what buildMockJwt's own
 * shape already guarantees for tokens this app itself issued). */
function requireAuth(request: Request): Response | null {
  const header = request.headers.get('Authorization') ?? request.headers.get('authorization');
  if (!header || !header.toLowerCase().startsWith('bearer ') || header.slice(7).trim() === '') {
    return fail(AdminErrorCode.UNAUTHENTICATED, 'Authentication required', 401);
  }
  return null;
}

/** Decodes the `sub` claim out of this mock's own unsigned JWT
 * (buildMockJwt's shape — header.payload.signature, base64url). Not a real
 * JWT verifier; only ever fed tokens this app itself issued, same trust
 * boundary as requireAuth above. */
function decodeMockJwt(request: Request): { sub: string } | null {
  const header = request.headers.get('Authorization') ?? request.headers.get('authorization');
  if (!header) return null;
  const token = header.replace(/^Bearer\s+/i, '').trim();
  const payloadSegment = token.split('.')[1];
  if (!payloadSegment) return null;
  try {
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { sub?: string };
    if (!payload.sub) return null;
    return { sub: payload.sub };
  } catch {
    return null;
  }
}

/** Stand-in for identity-auth's authorizer: resolves the caller's pages
 * from their roles (live, like production) and 403s unless `page` is one
 * of them. Client-side hiding is UX only — every mocked endpoint enforces
 * the same page access the real services do. Returns the response to send,
 * or null when allowed. */
function requirePage(request: Request, page: PageKey, forbiddenCode: string): Response | null {
  const authError = requireAuth(request);
  if (authError) return authError;
  const decoded = decodeMockJwt(request);
  const admin = decoded ? findById(decoded.sub) : undefined;
  if (!admin || !pagesForAdmin(admin).includes(page)) {
    return fail(forbiddenCode, 'Permission denied', 403);
  }
  return null;
}

function requireCustomerRole(request: Request): Response | null {
  return requirePage(request, 'customer_accounts', CustomerErrorCode.FORBIDDEN);
}

function requireInventoryRole(request: Request): Response | null {
  return requirePage(request, 'inventory', InventoryErrorCode.FORBIDDEN);
}

function requireCatalogRole(request: Request): Response | null {
  return requirePage(request, 'catalog', CatalogErrorCode.FORBIDDEN);
}

/** Admin-user and role management are SuperAdmin-only (the `users` and
 * `roles` pages are never assignable to other roles). */
function requireUsersPage(request: Request): Response | null {
  return requirePage(request, 'users', AdminErrorCode.FORBIDDEN);
}

const ROLE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{1,49}$/;

/** Validates a role list the way identity-auth's validate_roles does and
 * returns the stored names (alphabetical), or an error response. */
function resolveRoleNames(names: string[] | undefined): string[] | Response {
  if (!names || names.length === 0) {
    return fail(AdminErrorCode.INVALID_ROLE, 'Select at least one role', 422);
  }
  const unknown = names.filter((n) => !findRoleByName(n));
  if (unknown.length > 0) {
    return fail(AdminErrorCode.INVALID_ROLE, `Unknown role(s): ${unknown.join(', ')}`, 422);
  }
  return [...new Set(names.map((n) => findRoleByName(n)!.name))].sort();
}

function validatePages(pages: string[] | undefined): PageKey[] | Response {
  const allowed = ASSIGNABLE_PAGE_OPTIONS.map((p) => p.key);
  const bad = (pages ?? []).filter((p) => !allowed.includes(p as PageKey));
  if (bad.length > 0) {
    return fail(AdminErrorCode.INVALID_PAGE, `Unknown or non-assignable page(s): ${bad.join(', ')}`, 422);
  }
  return allowed.filter((k) => (pages ?? []).includes(k));
}

/** Builds the API-facing InventoryItem from the mutable DB record plus its
 * batches - `available`/`stockState` are ALWAYS derived here, never read
 * off a stored (and therefore staleable) field. See db.ts's own docstring
 * for why. */
function toInventoryItem(record: InventoryRecord): InventoryItem {
  const batches = getProductBatches(record.productId);
  const sellingEnabled = record.sellingEnabled !== false;
  // Same rule as the real service: selling off = out of stock, available 0,
  // whatever On Hand says.
  const available = sellingEnabled ? computeAvailable(record.onHand, record.reserved, batches) : 0;
  const stockState = sellingEnabled ? computeStockState(available, batches) : 'OUT_OF_STOCK';
  return {
    productId: record.productId,
    onHand: record.onHand,
    reserved: record.reserved,
    available,
    stockState,
    lowStockThreshold: record.lowStockThreshold,
    sellingEnabled,
  };
}

/** Projects the mock's full CatalogProduct record down to GET
 * /admin/products' narrower AdminProductListItem shape - mirrors the
 * real backend's AdminProductSummary projection (see api/types.ts's own
 * module docstring for why this is deliberately not the full shape). */
function toAdminProductListItem(product: CatalogProduct) {
  return {
    id: product.id,
    categoryId: product.categoryId,
    name: product.name,
    priceB2c: product.price,
    priceB2b: product.priceB2b,
    isActive: product.isActive,
    stockState: product.stockState,
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
  };
}

const VALID_BULK_ACTIONS: BulkCustomerAction[] = ['suspend', 'deactivate', 'reactivate'];

/** `body.action` comes straight off the wire (`as BulkCustomerStatusRequest`
 * is a compile-time-only assertion, not a runtime guarantee) — an
 * unrecognized value must be rejected explicitly rather than falling
 * through applyCustomerTransition's newStatus ternary to a default
 * behavior (previously: silently reactivating the account). */
function isValidBulkAction(action: unknown): action is BulkCustomerAction {
  return typeof action === 'string' && (VALID_BULK_ACTIONS as string[]).includes(action);
}

/** Applies an already-validated ('apply' outcome) status transition:
 * mutates the customer record and appends exactly one history row. Callers
 * must consult resolveCustomerTransition (customerTransitions.ts) first —
 * an 'error' outcome must be rejected with a 409 before reaching here, and
 * a 'noop' outcome must skip this function entirely (MA-139 FR-4's
 * idempotent-deactivate and the mirrored idempotent-reactivate-on-Active
 * case both require no duplicate history row on the no-op path, §9). */
function applyCustomerTransition(
  customer: CustomerAccount,
  action: BulkCustomerAction,
  reason: string | null,
  until: string | null,
  actorAdminId: string,
): CustomerAccount {
  const previousStatus = customer.status;
  const newStatus: CustomerStatus = action === 'suspend' ? 'Suspended' : action === 'deactivate' ? 'Deactivated' : 'Active';
  const now = new Date().toISOString();
  customer.status = newStatus;
  customer.statusReason = newStatus === 'Active' ? null : reason;
  customer.lastStatusChangeAt = now;
  appendCustomerHistory(customer.id, {
    previousStatus,
    newStatus,
    reason,
    effectiveFrom: until,
    actorAdminId,
    createdAt: now,
  });
  return customer;
}

// challengeToken -> { email }
const pendingLogins = new Map<string, { email: string }>();
// email -> { count, firstFailureAt }
const failedAttempts = new Map<string, { count: number; firstFailureAt: number }>();
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function isLockedOut(email: string): boolean {
  const record = failedAttempts.get(email);
  if (!record) return false;
  if (Date.now() - record.firstFailureAt > LOCKOUT_WINDOW_MS) {
    failedAttempts.delete(email);
    return false;
  }
  return record.count >= MAX_ATTEMPTS;
}

function recordFailure(email: string) {
  const existing = failedAttempts.get(email);
  if (!existing || Date.now() - existing.firstFailureAt > LOCKOUT_WINDOW_MS) {
    failedAttempts.set(email, { count: 1, firstFailureAt: Date.now() });
  } else {
    existing.count += 1;
  }
}

export const handlers = [
  // Orders/Transactions first: their customer lookup must precede
  // /v1/admin/customers/:id below.
  ...ordersHandlers(requirePage),

  http.post('/v1/admin/auth/login', async ({ request }) => {
    const body = (await request.json()) as LoginRequest;
    const user = findByEmail(body.email);

    // Never reveal whether the email exists — generic message for both
    // "no such account" and "wrong password", matching
    // IncorrectAdminCredentialsError (admin_exceptions.py).
    if (!user || body.password !== MOCK_PASSWORD) {
      return fail(AdminErrorCode.INCORRECT_CREDENTIALS, 'Incorrect email or password', 401);
    }

    if (user.status === 'Pending') {
      return fail(AdminErrorCode.ADMIN_ACCOUNT_PENDING, 'This account is pending activation', 403);
    }
    if (user.status === 'Deactivated') {
      return fail(AdminErrorCode.ADMIN_ACCOUNT_DEACTIVATED, 'This account has been deactivated', 403);
    }

    const challengeToken = crypto.randomUUID();
    pendingLogins.set(challengeToken, { email: user.email });
    setTimeout(() => pendingLogins.delete(challengeToken), CHALLENGE_TTL_MS);
    return ok({ challengeToken, expiresIn: CHALLENGE_TTL_MS / 1000 });
  }),

  http.post('/v1/admin/auth/2fa/verify', async ({ request }) => {
    const body = (await request.json()) as TwoFactorVerifyRequest;
    const pending = pendingLogins.get(body.challengeToken);
    if (!pending) {
      return fail(AdminErrorCode.CHALLENGE_EXPIRED, 'Challenge has expired, please log in again', 401);
    }

    const user = findByEmail(pending.email)!;
    if (user.status !== 'Active') {
      // Mirrors login_service.py's verify_2fa status re-check: the
      // admin could have been deactivated/reverted to Pending during
      // the 2FA window since login_password issued this challenge.
      pendingLogins.delete(body.challengeToken);
      return fail(AdminErrorCode.CHALLENGE_EXPIRED, 'Challenge has expired, please log in again', 401);
    }

    if (isLockedOut(pending.email)) {
      return fail(
        AdminErrorCode.ADMIN_ACCOUNT_LOCKED,
        'Account temporarily locked due to too many failed attempts',
        401,
      );
    }

    if (body.code !== MOCK_TOTP_CODE) {
      recordFailure(pending.email);
      if (isLockedOut(pending.email)) {
        return fail(
          AdminErrorCode.ADMIN_ACCOUNT_LOCKED,
          'Account temporarily locked due to too many failed attempts',
          401,
        );
      }
      return fail(AdminErrorCode.INVALID_2FA_CODE, 'Incorrect verification code', 401);
    }

    failedAttempts.delete(pending.email);
    pendingLogins.delete(body.challengeToken);
    user.lastLoginAt = new Date().toISOString();
    // email omitted here deliberately — see buildMockJwt's own docstring.
    const accessToken = buildMockJwt({ sub: user.id });
    return ok({
      accessToken,
      refreshToken: crypto.randomUUID(),
      idToken: buildMockJwt({ sub: user.id, email: user.email }),
      expiresIn: 900,
    });
  }),

  http.get('/v1/admin/directory', ({ request }) => {
    const authError = requireAuth(request);
    if (authError) return authError;
    const url = new URL(request.url);
    // Every active portal user, for an offline sale's "Sold by" (MA-165).
    if (url.searchParams.get('all') === 'true') {
      const active = adminUsers
        .filter((a) => a.status === 'Active')
        .map((a) => ({ id: a.id, name: a.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return ok({ items: active.slice(0, 500), truncated: active.length > 500 });
    }
    const ids = (url.searchParams.get('ids') ?? '').split(',').filter(Boolean);
    const items = ids.flatMap((id) => {
      const admin = findById(id);
      return admin ? [{ id, name: admin.name }] : [];
    });
    return ok({ items });
  }),

  http.get('/v1/admin/me/access', ({ request }) => {
    const authError = requireAuth(request);
    if (authError) return authError;
    const decoded = decodeMockJwt(request);
    const admin = decoded ? findById(decoded.sub) : undefined;
    if (!admin) return fail(AdminErrorCode.UNAUTHENTICATED, 'Authentication required', 401);
    return ok({ adminId: admin.id, name: admin.name, email: admin.email, roles: admin.roles, pages: pagesForAdmin(admin) });
  }),

  http.get('/v1/admin/roles', ({ request }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const sorted = [...adminRoles].sort((a, b) =>
      a.isSystem === b.isSystem ? a.name.localeCompare(b.name) : a.isSystem ? -1 : 1,
    );
    return ok({ items: sorted.map(withUserCount), pages: ASSIGNABLE_PAGE_OPTIONS });
  }),

  http.post('/v1/admin/roles', async ({ request }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const body = (await request.json()) as CreateRoleRequest;
    const name = (body.name ?? '').trim().replace(/\s+/g, ' ');
    if (!ROLE_NAME_PATTERN.test(name)) {
      return fail(AdminErrorCode.VALIDATION_ERROR, "Role name must be 2-50 characters: letters, numbers, spaces, '-' or '_'", 422);
    }
    if (findRoleByName(name)) {
      return fail(AdminErrorCode.ROLE_NAME_EXISTS, 'A role with this name already exists', 409);
    }
    const pages = validatePages(body.pages);
    if (pages instanceof Response) return pages;
    const now = new Date().toISOString();
    const role: AdminRoleDefinition = {
      id: nextRoleId(), name, description: body.description?.trim() || null, isSystem: false,
      pages, userCount: 0, createdAt: now, updatedAt: now,
    };
    adminRoles.push(role);
    return ok(withUserCount(role), 201);
  }),

  http.patch('/v1/admin/roles/:id', async ({ request, params }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const role = adminRoles.find((r) => r.id === params.id);
    if (!role) return fail(AdminErrorCode.ROLE_NOT_FOUND, 'Role not found', 404);
    if (role.isSystem) {
      return fail(AdminErrorCode.SYSTEM_ROLE_IMMUTABLE, 'The SuperAdmin role cannot be changed or deleted', 409);
    }
    const body = (await request.json()) as UpdateRoleRequest;
    // Validate every field first, like the real (transactional) backend:
    // a rejected request must not leave a half-applied change behind.
    let name: string | undefined;
    if (body.name !== undefined) {
      name = body.name.trim().replace(/\s+/g, ' ');
      if (!ROLE_NAME_PATTERN.test(name)) {
        return fail(AdminErrorCode.VALIDATION_ERROR, "Role name must be 2-50 characters: letters, numbers, spaces, '-' or '_'", 422);
      }
      const clash = findRoleByName(name);
      if (clash && clash.id !== role.id) {
        return fail(AdminErrorCode.ROLE_NAME_EXISTS, 'A role with this name already exists', 409);
      }
    }
    let pages: PageKey[] | undefined;
    if (body.pages !== undefined) {
      const validated = validatePages(body.pages);
      if (validated instanceof Response) return validated;
      pages = validated;
    }

    if (name !== undefined) {
      // Users reference roles by id in the real backend, so a rename
      // carries over to them; mirror that here.
      const oldName = role.name.toLowerCase();
      for (const user of adminUsers) {
        user.roles = user.roles.map((r) => (r.toLowerCase() === oldName ? name! : r)).sort();
      }
      role.name = name;
    }
    if (body.description !== undefined) role.description = body.description?.trim() || null;
    if (pages !== undefined) role.pages = pages;
    role.updatedAt = new Date().toISOString();
    return ok(withUserCount(role));
  }),

  http.delete('/v1/admin/roles/:id', ({ request, params }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const role = adminRoles.find((r) => r.id === params.id);
    if (!role) return fail(AdminErrorCode.ROLE_NOT_FOUND, 'Role not found', 404);
    if (role.isSystem) {
      return fail(AdminErrorCode.SYSTEM_ROLE_IMMUTABLE, 'The SuperAdmin role cannot be changed or deleted', 409);
    }
    const inUse = withUserCount(role).userCount;
    if (inUse > 0) {
      return fail(AdminErrorCode.ROLE_IN_USE, `Role '${role.name}' is assigned to ${inUse} user(s). Remove it from those users before deleting it.`, 409);
    }
    resetAdminRoles(adminRoles.filter((r) => r.id !== role.id));
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('/v1/admin/users', ({ request }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    return ok({ items: adminUsers, total: adminUsers.length, page: 1, pageSize: adminUsers.length });
  }),

  http.post('/v1/admin/users', async ({ request }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const body = (await request.json()) as CreateAdminUserRequest;
    const roles = resolveRoleNames(body.roles);
    if (roles instanceof Response) return roles;
    if (findByEmail(body.email)) {
      return fail(AdminErrorCode.ADMIN_EMAIL_EXISTS, 'An admin with this email already exists', 409);
    }
    const now = new Date().toISOString();
    const newUser: AdminUser = {
      id: nextId(),
      name: body.name,
      email: body.email,
      roles,
      status: 'Pending',
      lastLoginAt: null,
      ipAllowlist: [],
      maxConcurrentSessions: null,
      createdBy: 'admin-1',
      createdAt: now,
      updatedAt: now,
    };
    adminUsers.push(newUser);
    return ok(newUser, 201);
  }),

  http.patch('/v1/admin/users/:id', async ({ request, params }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const user = findById(params.id as string);
    if (!user) {
      return fail(AdminErrorCode.ADMIN_NOT_FOUND, 'Admin user not found', 404);
    }
    const body = (await request.json()) as UpdateAdminUserRequest;
    if (body.roles !== undefined) {
      const roles = resolveRoleNames(body.roles);
      if (roles instanceof Response) return roles;
      const stillHasSuperAdmin = adminUsers.some(
        (a) => a.id !== user.id && a.status === 'Active' && a.roles.includes('SuperAdmin'),
      );
      if (user.roles.includes('SuperAdmin') && !roles.includes('SuperAdmin') && !stillHasSuperAdmin) {
        return fail(AdminErrorCode.LAST_SUPER_ADMIN, 'At least one active SuperAdmin must remain', 409);
      }
      user.roles = roles;
    }
    if (body.ipAllowlist !== undefined) user.ipAllowlist = body.ipAllowlist;
    if (body.maxConcurrentSessions !== undefined) user.maxConcurrentSessions = body.maxConcurrentSessions;
    user.updatedAt = new Date().toISOString();
    return ok(user);
  }),

  http.post('/v1/admin/users/:id/deactivate', ({ request, params }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const user = findById(params.id as string);
    if (!user) {
      return fail(AdminErrorCode.ADMIN_NOT_FOUND, 'Admin user not found', 404);
    }
    user.status = 'Deactivated';
    user.updatedAt = new Date().toISOString();
    return ok(user);
  }),

  http.post('/v1/admin/users/:id/reactivate', ({ request, params }) => {
    const authError = requireUsersPage(request);
    if (authError) return authError;
    const user = findById(params.id as string);
    if (!user) {
      return fail(AdminErrorCode.ADMIN_NOT_FOUND, 'Admin user not found', 404);
    }
    user.status = 'Active';
    user.updatedAt = new Date().toISOString();
    return ok(user);
  }),

  // ---- MA-141 Customer Account Management (MA-139 contract) ----

  http.get('/v1/admin/customers', ({ request }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    // `status` and `pageSize` as the User service reads them; with neither,
    // everything (as the Customers page has always been served here).
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const pageSizeParam = url.searchParams.get('pageSize');
    const rows = status ? customerAccounts.filter((c) => c.status === status) : customerAccounts;
    const pageSize = pageSizeParam ? Number(pageSizeParam) : rows.length;
    return ok({ items: rows.slice(0, pageSize), total: rows.length, page: 1, pageSize });
  }),

  http.post('/v1/admin/customers', async ({ request }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const body = (await request.json()) as CreateCustomerRequest;
    if (!/^\+91\d{10}$/.test(body.mobile ?? '')) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, 'Enter a 10-digit Indian mobile number', 400);
    }
    const digits = (m: string) => m.replace(/\D/g, '').slice(-10);
    if (customerAccounts.some((c) => digits(c.mobile) === digits(body.mobile))) {
      return fail(CustomerErrorCode.CUSTOMER_ALREADY_EXISTS, 'A customer with this mobile number already exists', 409);
    }
    if (body.address.pincode.startsWith('0')) {
      return fail(CustomerErrorCode.NOT_SERVICEABLE, `We don't deliver to pincode ${body.address.pincode} yet`, 422);
    }
    const customer: CustomerAccount = {
      id: nextCustomerId(),
      name: body.name.trim(),
      mobile: body.mobile,
      email: body.email?.trim().toLowerCase() || null,
      accountType: body.accountType === 'B2B' ? 'B2B' : 'B2C',
      status: 'Active',
      statusReason: null,
      lastStatusChangeAt: null,
    };
    customerAccounts.unshift(customer);
    setCustomerAddresses(customer.id, [{ id: `address-${customer.id}`, ...body.address, isDefault: true }]);
    const actor = decodeMockJwt(request)?.sub ?? 'admin-1';
    if (body.status === 'Suspended') applyCustomerTransition(customer, 'suspend', body.reason, body.until, actor);
    if (body.status === 'Deactivated') applyCustomerTransition(customer, 'deactivate', body.reason, null, actor);
    return ok(
      {
        ...customer,
        statusHistory: getCustomerHistory(customer.id),
        addresses: getCustomerAddresses(customer.id),
        profileHistory: [],
      },
      201,
    );
  }),

  http.get('/v1/admin/customers/:id', ({ request, params }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const customer = findCustomerById(params.id as string);
    if (!customer) {
      return fail(CustomerErrorCode.CUSTOMER_NOT_FOUND, 'Customer account not found', 404);
    }
    return ok({
      ...customer,
      statusHistory: getCustomerHistory(customer.id),
      addresses: getCustomerAddresses(customer.id),
      profileHistory: getCustomerProfileHistory(customer.id),
    });
  }),

  http.post('/v1/admin/customers/:id/suspend', async ({ request, params }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const customer = findCustomerById(params.id as string);
    if (!customer) {
      return fail(CustomerErrorCode.CUSTOMER_NOT_FOUND, 'Customer account not found', 404);
    }
    const body = (await request.json()) as SuspendCustomerRequest;
    if (!body.reason?.trim() || !body.until) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, 'Reason and an end date are required to suspend an account', 400);
    }
    // FR-3/§9: suspending an already-Suspended account is a real update
    // (until/reason change, new history row) — not idempotent-as-a-no-op.
    // Only suspending an already-Deactivated account is rejected (409):
    // must reactivate first.
    const transition = resolveCustomerTransition('suspend', customer.status);
    if (transition.kind === 'error') {
      return fail(CustomerErrorCode.INVALID_STATUS_TRANSITION, transition.message, 409);
    }
    const decoded = decodeMockJwt(request);
    const updated = applyCustomerTransition(customer, 'suspend', body.reason.trim(), body.until, decoded?.sub ?? 'admin-1');
    return ok(updated);
  }),

  http.post('/v1/admin/customers/:id/deactivate', async ({ request, params }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const customer = findCustomerById(params.id as string);
    if (!customer) {
      return fail(CustomerErrorCode.CUSTOMER_NOT_FOUND, 'Customer account not found', 404);
    }
    const body = (await request.json()) as DeactivateCustomerRequest;
    if (!body.reason?.trim()) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, 'Reason is required to deactivate an account', 400);
    }
    // FR-4: deactivate is idempotent — an already-Deactivated account
    // returns 200 with the unchanged account (no duplicate history row,
    // no error). This endpoint never returns 409 (spec §6 workflow).
    const decoded = decodeMockJwt(request);
    const transition = resolveCustomerTransition('deactivate', customer.status);
    const updated =
      transition.kind === 'noop'
        ? customer
        : applyCustomerTransition(customer, 'deactivate', body.reason.trim(), null, decoded?.sub ?? 'admin-1');
    return ok(updated);
  }),

  http.post('/v1/admin/customers/:id/reactivate', async ({ request, params }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const customer = findCustomerById(params.id as string);
    if (!customer) {
      return fail(CustomerErrorCode.CUSTOMER_NOT_FOUND, 'Customer account not found', 404);
    }
    const body = (await request.json().catch(() => ({}))) as ReactivateCustomerRequest;
    // FR-5: reactivate has no 409 case at all. Reactivating an
    // already-Active account is idempotent (200, unchanged, no duplicate
    // history row); Suspended/Deactivated both apply normally.
    const decoded = decodeMockJwt(request);
    const transition = resolveCustomerTransition('reactivate', customer.status);
    const updated =
      transition.kind === 'noop'
        ? customer
        : applyCustomerTransition(
            customer,
            'reactivate',
            body.reason?.trim() || null,
            null,
            decoded?.sub ?? 'admin-1',
          );
    return ok(updated);
  }),

  http.post('/v1/admin/customers/bulk-status', async ({ request }) => {
    const authError = requireCustomerRole(request);
    if (authError) return authError;
    const body = (await request.json()) as BulkCustomerStatusRequest;
    const decoded = decodeMockJwt(request);

    if (!isValidBulkAction(body.action)) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, `Unsupported bulk action: ${String(body.action)}`, 400);
    }

    if (body.action === 'suspend' && (!body.reason?.trim() || !body.until)) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, 'Reason and an end date are required to suspend an account', 400);
    }
    if (body.action === 'deactivate' && !body.reason?.trim()) {
      return fail(CustomerErrorCode.VALIDATION_ERROR, 'Reason is required to deactivate an account', 400);
    }

    // §9 "Network failure mid-bulk-action": the UI only ever learns what the
    // server actually completed via this per-row array — nothing here is an
    // optimistic guess, each row is independently validated and applied
    // against the same state machine as the single-account endpoints above
    // (resolveCustomerTransition), so bulk and single behavior never drift.
    const results: BulkCustomerStatusResultItem[] = body.customerIds.map((customerId) => {
      const customer = findCustomerById(customerId);
      if (!customer) {
        return {
          customerId,
          success: false,
          errorCode: CustomerErrorCode.CUSTOMER_NOT_FOUND,
          message: 'Customer account no longer exists.',
        };
      }
      const transition = resolveCustomerTransition(body.action, customer.status);
      if (transition.kind === 'error') {
        return {
          customerId,
          success: false,
          errorCode: CustomerErrorCode.INVALID_STATUS_TRANSITION,
          message: transition.message,
        };
      }
      if (transition.kind === 'apply') {
        applyCustomerTransition(
          customer,
          body.action,
          body.reason?.trim() || null,
          body.until ?? null,
          decoded?.sub ?? 'admin-1',
        );
      }
      // transition.kind === 'noop': idempotent success, no mutation, no
      // duplicate history row — still reported as success: true, since
      // nothing about the request failed.
      return { customerId, success: true, errorCode: null };
    });

    return ok({ results });
  }),

  // ---- MA-151 Admin Inventory Management (MA-150/MA-119 contract) ----

  http.get('/v1/inventory', ({ request }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const url = new URL(request.url);
    const stockStateParam = url.searchParams.get('stockState');
    let items = inventoryRecords.map(toInventoryItem);
    if (stockStateParam) {
      items = items.filter((item) => item.stockState === stockStateParam);
    }
    return ok({ items, total: items.length, page: 1, pageSize: items.length });
  }),

  http.get('/v1/inventory/:productId/batches', ({ request, params }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const record = findInventoryRecord(params.productId as string);
    if (!record) {
      return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    // FR-3: oldest-expiry-first - matches MA-150 FR-2's own FIFO draw
    // order, so what the admin sees matches real draw order.
    const batches = [...getProductBatches(record.productId)].sort(
      (a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime(),
    );
    return ok({ items: batches });
  }),

  http.get('/v1/inventory/:productId/audit-log', ({ request, params }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const record = findInventoryRecord(params.productId as string);
    if (!record) {
      return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    // Already stored newest-first (appendProductAuditEntry only ever
    // unshifts) - FR-3's "newest-first" audit-trail requirement.
    const entries = getProductAuditLog(record.productId);
    return ok({ items: entries, total: entries.length, page: 1, pageSize: entries.length || 50 });
  }),

  // GET /v1/inventory/{productId} (aggregate detail, MA-118) - kept after
  // the two more specific /:productId/batches and /:productId/audit-log
  // routes above since MSW matches path patterns in registration order
  // and a bare '/:productId' would otherwise shadow them (same ordering
  // lesson vite.config.ts's own comment calls out for its proxy rules).
  http.get('/v1/inventory/:productId', ({ request, params }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const record = findInventoryRecord(params.productId as string);
    if (!record) {
      return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    return ok(toInventoryItem(record));
  }),

  http.patch('/v1/inventory/:productId/selling', async ({ request, params }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const record = findInventoryRecord(params.productId as string);
    if (!record) return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    const body = (await request.json()) as { enabled?: unknown; reason?: string };
    if (typeof body.enabled !== 'boolean') {
      return fail(InventoryErrorCode.VALIDATION_ERROR, 'enabled must be true or false', 400);
    }
    const wasEnabled = record.sellingEnabled !== false;
    if (wasEnabled === body.enabled) return ok({ item: toInventoryItem(record), auditEntry: null });

    record.sellingEnabled = body.enabled;
    const note = body.enabled ? 'Selling turned on' : 'Selling turned off';
    const reason = body.reason?.trim();
    const decoded = decodeMockJwt(request);
    const auditEntry = {
      actionType: 'ADJUST' as const,
      previousOnHand: record.onHand,
      newOnHand: record.onHand,
      quantityDelta: 0,
      reason: reason ? `${note}: ${reason}` : note,
      actorAdminId: decoded?.sub ?? 'admin-1',
      createdAt: new Date().toISOString(),
    };
    appendProductAuditEntry(record.productId, auditEntry);
    return ok({ item: toInventoryItem(record), auditEntry });
  }),

  http.patch('/v1/inventory', async ({ request }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const body = (await request.json()) as AdjustInventoryRequest;

    if (!body.reason?.trim()) {
      return fail(InventoryErrorCode.VALIDATION_ERROR, 'Reason is required to adjust stock.', 400);
    }
    if (!Number.isInteger(body.quantityDelta) || body.quantityDelta === 0) {
      return fail(InventoryErrorCode.VALIDATION_ERROR, 'Quantity must be a non-zero whole number.', 400);
    }

    const record = findInventoryRecord(body.productId);
    if (!record) {
      return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }

    // FR-4/section 9/10: the two floor-at-zero checks MUST stay two
    // distinct checks with two distinct messages - see
    // checkAdjustmentFloor's own docstring. Never collapse this into one
    // generic rejection.
    const batches = getProductBatches(record.productId);
    const check = checkAdjustmentFloor(record.onHand, record.reserved, body.quantityDelta, batches);
    if (!check.ok) {
      return fail(check.errorCode, check.message, 400);
    }

    const previousOnHand = record.onHand;
    record.onHand = previousOnHand + body.quantityDelta;
    const decoded = decodeMockJwt(request);
    appendProductAuditEntry(record.productId, {
      actionType: 'ADJUST',
      previousOnHand,
      newOnHand: record.onHand,
      quantityDelta: body.quantityDelta,
      reason: body.reason.trim(),
      actorAdminId: decoded?.sub ?? 'admin-1',
      createdAt: new Date().toISOString(),
    });

    return ok(toInventoryItem(record));
  }),

  http.post('/v1/inventory/receive', async ({ request }) => {
    const authError = requireInventoryRole(request);
    if (authError) return authError;
    const body = (await request.json()) as ReceiveStockRequest;

    if (!Number.isInteger(body.quantity) || body.quantity <= 0) {
      return fail(InventoryErrorCode.VALIDATION_ERROR, 'Quantity must be a positive whole number.', 400);
    }
    // FR-5/section 9: a past expiry date must be rejected here too (client
    // validation is UX only, never the authorization/validation boundary) -
    // reuses the exact isFutureDate check the Suspend dialog's "Until"
    // field already established, rather than inventing a second one.
    if (!body.expiryDate || !isFutureDate(body.expiryDate)) {
      return fail(InventoryErrorCode.VALIDATION_ERROR, 'Expiry date must be a future date.', 400);
    }

    const record = findInventoryRecord(body.productId);
    if (!record) {
      return fail(InventoryErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }

    const batchId = nextBatchId();
    const receivedAt = new Date().toISOString();
    const newBatch: StockBatch = {
      batchId,
      quantity: body.quantity,
      expiryDate: body.expiryDate,
      availableFrom: null,
      receivedAt,
    };
    appendProductBatch(record.productId, newBatch);

    const previousOnHand = record.onHand;
    record.onHand = previousOnHand + body.quantity;
    const decoded = decodeMockJwt(request);
    appendProductAuditEntry(record.productId, {
      actionType: 'RECEIVE',
      previousOnHand,
      newOnHand: record.onHand,
      quantityDelta: body.quantity,
      reason: body.reason?.trim() || null,
      actorAdminId: decoded?.sub ?? 'admin-1',
      createdAt: receivedAt,
    });

    const batches = getProductBatches(record.productId);
    const available = computeAvailable(record.onHand, record.reserved, batches);

    return ok(
      {
        batchId,
        productId: record.productId,
        quantity: body.quantity,
        expiryDate: body.expiryDate,
        stock: { onHand: record.onHand, reserved: record.reserved, available },
      },
      201,
    );
  }),

  // ---- MA-157 Admin Catalog Management (MA-156 contract) ----

  http.get('/v1/admin/products', ({ request }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const url = new URL(request.url);
    const categoryId = url.searchParams.get('categoryId');
    const isActiveParam = url.searchParams.get('isActive');
    let items = catalogProducts.map(toAdminProductListItem);
    if (categoryId) {
      items = items.filter((p) => p.categoryId === categoryId);
    }
    if (isActiveParam !== null) {
      const wantActive = isActiveParam === 'true';
      items = items.filter((p) => p.isActive === wantActive);
    }
    return ok({ items, total: items.length, page: 1, pageSize: items.length || 50 });
  }),

  http.get('/v1/categories', ({ request }) => {
    // No auth required - matches the real backend's own public read
    // (MA-156 §4: only the admin-write routes are gated).
    void request;
    return ok(catalogCategories);
  }),

  http.get('/v1/products/:productId/audit-log', ({ request, params }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const product = findCatalogProduct(params.productId as string);
    if (!product) {
      return fail(CatalogErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    // Already stored newest-first (appendCatalogAuditEntry only ever
    // unshifts) - FR-4's "newest-first" audit-trail requirement.
    const entries = getCatalogAuditLog(product.id);
    return ok({ items: entries, total: entries.length, page: 1, pageSize: entries.length || 50 });
  }),

  // GET /v1/products/{productId} (full detail, FR-4) - kept after the
  // more specific /:productId/audit-log route above since MSW matches
  // path patterns in registration order and a bare '/:productId' would
  // otherwise shadow it (same ordering lesson the inventory handlers
  // above, and vite.config.ts's proxy rules, both already apply). No
  // auth required - matches the real GET /products/{id}'s own public
  // read (same endpoint the consumer app uses; FR-7's is_active-doesn't-
  // 404 behavior from MA-156 lives here too, not just on the real
  // backend).
  // Catalog's public search: active products whose name matches.
  http.get('/v1/search', ({ request }) => {
    const authError = requireAuth(request);
    if (authError) return authError;
    const q = (new URL(request.url).searchParams.get('q') ?? '').trim().toLowerCase();
    const products = catalogProducts.filter((p) => p.isActive && (!q || p.name.toLowerCase().includes(q)));
    return ok({ products });
  }),

  http.get('/v1/products/:productId', ({ request, params }) => {
    void request;
    const product = findCatalogProduct(params.productId as string);
    if (!product) {
      const inventoryName = inventoryProductNames[params.productId as string];
      if (inventoryName) {
        return ok({ ...catalogProducts[0], id: params.productId as string, name: inventoryName });
      }
      return fail(CatalogErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    return ok(product);
  }),

  http.post('/v1/products', async ({ request }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const body = (await request.json()) as CreateCatalogProductRequest;

    if (!body.name?.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'name must not be empty', 400);
    }
    if (!body.unit?.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'unit must not be empty', 400);
    }
    if (!(body.priceB2c > 0)) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'priceB2c must be a positive number', 400);
    }
    if (!findCatalogCategory(body.categoryId)) {
      return fail(CatalogErrorCode.CATEGORY_NOT_FOUND, `Unknown category '${body.categoryId}'`, 404);
    }

    const product: CatalogProduct = {
      id: nextCatalogProductId(),
      categoryId: body.categoryId,
      name: body.name,
      description: body.description,
      unit: body.unit,
      price: body.priceB2c,
      priceB2b: body.priceB2b ?? null,
      imageUrl: body.imageUrl ?? null,
      tag: body.tag ?? null,
      subscriptionEligible: body.subscriptionEligible,
      isVeg: body.isVeg,
      isOrganic: body.isOrganic,
      stockState: 'IN_STOCK',
      availableFrom: null,
      isActive: true,
      hsnCode: body.hsnCode ?? null,
      taxRate: body.taxRate ?? null,
    };
    catalogProducts.push(product);

    const decoded = decodeMockJwt(request);
    appendCatalogAuditEntry(product.id, {
      id: nextCatalogAuditId(),
      productId: product.id,
      adminId: decoded?.sub ?? 'admin-1',
      action: 'CREATE',
      previousValue: null,
      newValue: { ...product },
      reason: body.reason ?? null,
      createdAt: new Date().toISOString(),
    });

    return ok(product, 201);
  }),

  http.put('/v1/admin/products/:productId/image', async ({ request, params }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const product = findCatalogProduct(params.productId as string);
    if (!product) return fail(CatalogErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const startsWith = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
    const type = startsWith([0xff, 0xd8, 0xff])
      ? 'image/jpeg'
      : startsWith([0x89, 0x50, 0x4e, 0x47])
        ? 'image/png'
        : startsWith([0x52, 0x49, 0x46, 0x46]) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
          ? 'image/webp'
          : null;
    if (bytes.length === 0) return fail(CatalogErrorCode.VALIDATION_ERROR, 'Choose an image to upload', 400);
    if (bytes.length > 5 * 1024 * 1024) return fail(CatalogErrorCode.VALIDATION_ERROR, 'Image must be 5 MB or smaller', 400);
    if (!type) return fail(CatalogErrorCode.VALIDATION_ERROR, 'Upload a JPG, PNG or WebP image', 400);
    let binary = '';
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    product.imageUrl = `data:${type};base64,${btoa(binary)}`;
    return ok(product);
  }),

  http.patch('/v1/products/:productId', async ({ request, params }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const product = findCatalogProduct(params.productId as string);
    if (!product) {
      return fail(CatalogErrorCode.PRODUCT_NOT_FOUND, 'Product not found', 404);
    }
    const body = (await request.json()) as UpdateCatalogProductRequest;

    if (body.categoryId !== undefined && !findCatalogCategory(body.categoryId)) {
      return fail(CatalogErrorCode.CATEGORY_NOT_FOUND, `Unknown category '${body.categoryId}'`, 404);
    }
    if (body.priceB2c !== undefined && !(body.priceB2c > 0)) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'priceB2c must be a positive number', 400);
    }
    if (body.name !== undefined && !body.name.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'name must not be empty', 400);
    }
    if (body.unit !== undefined && !body.unit.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'unit must not be empty', 400);
    }

    // Only the fields the caller actually sent get diffed into the audit
    // row's previous/new value - matches MA-156 FR-2's "changed fields
    // only" audit shape, not the whole row.
    const previousValue: Record<string, unknown> = {};
    const newValue: Record<string, unknown> = {};
    const fieldMap: Record<string, keyof CatalogProduct> = {
      categoryId: 'categoryId',
      name: 'name',
      description: 'description',
      unit: 'unit',
      priceB2c: 'price',
      priceB2b: 'priceB2b',
      imageUrl: 'imageUrl',
      tag: 'tag',
      subscriptionEligible: 'subscriptionEligible',
      isVeg: 'isVeg',
      isOrganic: 'isOrganic',
      hsnCode: 'hsnCode',
      taxRate: 'taxRate',
      isActive: 'isActive',
    };
    for (const [wireKey, productKey] of Object.entries(fieldMap) as [keyof UpdateCatalogProductRequest, keyof CatalogProduct][]) {
      if (body[wireKey] === undefined) continue;
      const nextVal = body[wireKey];
      if (product[productKey] === nextVal) continue;
      previousValue[wireKey] = product[productKey];
      (product as unknown as Record<string, unknown>)[productKey] = nextVal;
      newValue[wireKey] = nextVal;
    }

    if (Object.keys(newValue).length > 0) {
      const decoded = decodeMockJwt(request);
      appendCatalogAuditEntry(product.id, {
        id: nextCatalogAuditId(),
        productId: product.id,
        adminId: decoded?.sub ?? 'admin-1',
        action: 'UPDATE',
        previousValue,
        newValue,
        reason: body.reason ?? null,
        createdAt: new Date().toISOString(),
      });
    }

    return ok(product);
  }),

  http.post('/v1/categories', async ({ request }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const body = (await request.json()) as CreateCatalogCategoryRequest;
    // Mirrors the product handlers' own validation above - client
    // validation is UX only, never the authorization/validation
    // boundary (same principle AdjustStockDialog's own comment states).
    if (!body.name?.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'name must not be empty', 400);
    }
    if (!body.iconName?.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'iconName must not be empty', 400);
    }
    const category = {
      id: nextCatalogCategoryId(),
      name: body.name,
      iconName: body.iconName,
      sortOrder: body.sortOrder ?? 0,
    };
    catalogCategories.push(category);
    return ok(category, 201);
  }),

  http.patch('/v1/categories/:categoryId', async ({ request, params }) => {
    const authError = requireCatalogRole(request);
    if (authError) return authError;
    const category = findCatalogCategory(params.categoryId as string);
    if (!category) {
      return fail(CatalogErrorCode.CATEGORY_NOT_FOUND, 'Category not found', 404);
    }
    const body = (await request.json()) as UpdateCatalogCategoryRequest;
    if (body.name !== undefined && !body.name.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'name must not be empty', 400);
    }
    if (body.iconName !== undefined && !body.iconName.trim()) {
      return fail(CatalogErrorCode.VALIDATION_ERROR, 'iconName must not be empty', 400);
    }
    if (body.name !== undefined) category.name = body.name;
    if (body.iconName !== undefined) category.iconName = body.iconName;
    if (body.sortOrder !== undefined) category.sortOrder = body.sortOrder;
    return ok(category);
  }),
];
