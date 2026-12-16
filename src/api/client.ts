import {
  SetSellingRequest,
  SetSellingResponseData,
  AdminAccess,
  AdminRoleDefinition,
  CreateRoleRequest,
  ListRolesResponseData,
  UpdateRoleRequest,
  AdjustInventoryRequest,
  ApiEnvelope,
  ApiError,
  BulkCustomerStatusRequest,
  BulkCustomerStatusResponseData,
  CatalogCategory,
  CatalogProduct,
  CreateAdminUserRequest,
  CreateCatalogCategoryRequest,
  CreateCatalogProductRequest,
  AdminUser,
  CustomerAccount,
  CustomerAccountDetail,
  CustomerStatus,
  CreateCustomerRequest,
  DeactivateCustomerRequest,
  InventoryItem,
  ListAdminProductsResponseData,
  ListAdminUsersResponseData,
  ListCatalogAuditLogResponseData,
  ListCustomerAccountsResponseData,
  ListInventoryAuditLogResponseData,
  ListInventoryResponseData,
  ListStockBatchesResponseData,
  LoginRequest,
  LoginResponseData,
  ReactivateCustomerRequest,
  ReceiveStockRequest,
  ReceiveStockResponseData,
  StockState,
  SuspendCustomerRequest,
  TwoFactorVerifyRequest,
  TwoFactorVerifyResponseData,
  UpdateAdminUserRequest,
  UpdateCatalogCategoryRequest,
  UpdateCatalogProductRequest,
} from './types';
import type {
  AdminOrder,
  AdminOrderFilters,
  AdminPage,
  AdminPayment,
  AdminPaymentDetail,
  CancelOrderRequest,
  CustomerSummary,
  EditOfflineSaleRequest,
  MarkPaidRequest,
  OfflineCorrectionRequest,
  RecordOfflineSaleRequest,
  PaymentFilters,
  WalletLedgerEntry,
  WalletTransactionFilters,
} from './types';
import { isTokenExpired } from '../utils/tokenExpiry';

const BASE_URL = '/v1';

/** Session-expiry hook, wired up by AuthContext so the client can trigger a
 * redirect-to-login without a circular import. Fires on any 401
 * (UNAUTHENTICATED) — including the case this used to special-case as a
 * separate "ACCESS_REVOKED" 403 (a code the real backend never emits: its
 * documented behavior is that an already-issued access token stays valid
 * until natural JWT expiry — see MA-129 §9 / user_service.py's own
 * docstring — so there is no immediate 403 to react to on a mid-session
 * role change or deactivation). A 403 from a real permission check
 * (FORBIDDEN) is not a forced logout (services/README.md §5c's
 * 401→re-authenticate / 403→permission-denied mapping); it fires
 * onForbidden below so the admin's access is re-checked. */
let onSessionExpired: (() => void) | null = null;
export function setOnSessionExpired(cb: (() => void) | null) {
  onSessionExpired = cb;
}

/** Permission-denied hook, wired up by AuthContext. Fires on any 403 from an
 * authenticated call: the admin's roles may have changed (or their account
 * been deactivated) since the page loaded, so AuthContext re-checks their
 * access. If they've lost the page, its route guard sends them to /403; if
 * the account is no longer active they're signed out. The request itself
 * still fails with the server's message. */
let onForbidden: (() => void) | null = null;
export function setOnForbidden(cb: (() => void) | null) {
  onForbidden = cb;
}

let getAccessToken: () => string | null = () => null;
export function setAccessTokenGetter(fn: () => string | null) {
  getAccessToken = fn;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  opts: { auth?: boolean } = { auth: true },
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (opts.auth !== false) {
    const token = getAccessToken();
    if (token) {
      // Check the session before every operation: an expired token would
      // only be refused by the server, so sign out now instead of sending it.
      if (isTokenExpired(token)) {
        onSessionExpired?.();
        throw new ApiError('UNAUTHENTICATED', 'Your session expired. Please log in again.', 401);
      }
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError('NETWORK_ERROR', "Couldn't reach the server. Check your connection and try again.", 0);
  }

  if (response.status === 401 && opts.auth !== false) {
    onSessionExpired?.();
  }
  if (response.status === 403 && opts.auth !== false) {
    onForbidden?.();
  }

  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ApiEnvelope<T>;
  } catch {
    // no body (e.g. some 204s) — fall through
  }

  if (!response.ok) {
    if (body && body.status === 'error') {
      const { errorCode, message, ...details } = body.data as { errorCode: string; message: string } & Record<
        string,
        unknown
      >;
      throw new ApiError(errorCode, message, response.status, details);
    }
    if (response.status === 403) {
      throw new ApiError('FORBIDDEN', 'Permission denied', 403);
    }
    if (response.status >= 500) {
      throw new ApiError('SERVER_ERROR', 'Something went wrong. Try again.', response.status);
    }
    throw new ApiError('UNKNOWN_ERROR', 'Something went wrong. Try again.', response.status);
  }

  if (body && body.status === 'success') {
    return body.data;
  }

  return undefined as unknown as T;
}

/** `?a=1&b=2` from the set values (undefined, null and '' are left out). */
function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const authApi = {
  login: (payload: LoginRequest) =>
    request<LoginResponseData>(
      '/admin/auth/login',
      { method: 'POST', body: JSON.stringify(payload) },
      { auth: false },
    ),
  verify2fa: (payload: TwoFactorVerifyRequest) =>
    request<TwoFactorVerifyResponseData>(
      '/admin/auth/2fa/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      { auth: false },
    ),
};

export const adminUsersApi = {
  list: () => request<ListAdminUsersResponseData>('/admin/users', { method: 'GET' }),
  create: (payload: CreateAdminUserRequest) =>
    request<AdminUser>('/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: UpdateAdminUserRequest) =>
    request<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deactivate: (id: string) =>
    request<AdminUser>(`/admin/users/${id}/deactivate`, { method: 'POST' }),
  reactivate: (id: string) =>
    request<AdminUser>(`/admin/users/${id}/reactivate`, { method: 'POST' }),
};

// Role-based page access (identity-auth).
// Admin ids -> names (any signed-in admin), for "Modified By" columns.
// At most 100 ids per call.
export const adminDirectoryApi = {
  lookup: (ids: string[]) =>
    request<{ items: { id: string; name: string }[] }>(
      `/admin/directory?ids=${encodeURIComponent(ids.slice(0, 100).join(','))}`,
      { method: 'GET' },
    ).then((d) => d.items),
  // Every active portal user, for "Sold by" (MA-165). `truncated` past 500.
  listAll: () =>
    request<{ items: { id: string; name: string }[]; truncated: boolean }>('/admin/directory?all=true', {
      method: 'GET',
    }),
};

export const adminAccessApi = {
  me: () => request<AdminAccess>('/admin/me/access', { method: 'GET' }),
};

export const adminRolesApi = {
  list: () => request<ListRolesResponseData>('/admin/roles', { method: 'GET' }),
  create: (payload: CreateRoleRequest) =>
    request<AdminRoleDefinition>('/admin/roles', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: UpdateRoleRequest) =>
    request<AdminRoleDefinition>(`/admin/roles/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => request<void>(`/admin/roles/${id}`, { method: 'DELETE' }),
};

// MA-139 (User Service) customer-account-management endpoints — see
// specs/portal-ui/tasks/MA/MA-39/MA-141.md §4/§6.
export const customerAccountsApi = {
  // No arguments: the service's default page, as the Customers page loads it.
  // `status`/`pageSize` (1-100) are for counts, e.g. the dashboard's
  // `{ status, pageSize: 1 }` reads only `total`.
  list: (params: { status?: CustomerStatus; pageSize?: number } = {}) =>
    request<ListCustomerAccountsResponseData>(`/admin/customers${queryString(params)}`, { method: 'GET' }),
  get: (id: string) => request<CustomerAccountDetail>(`/admin/customers/${id}`, { method: 'GET' }),
  create: (payload: CreateCustomerRequest) =>
    request<CustomerAccountDetail>('/admin/customers', { method: 'POST', body: JSON.stringify(payload) }),
  suspend: (id: string, payload: SuspendCustomerRequest) =>
    request<CustomerAccount>(`/admin/customers/${id}/suspend`, { method: 'POST', body: JSON.stringify(payload) }),
  deactivate: (id: string, payload: DeactivateCustomerRequest) =>
    request<CustomerAccount>(`/admin/customers/${id}/deactivate`, { method: 'POST', body: JSON.stringify(payload) }),
  reactivate: (id: string, payload: ReactivateCustomerRequest) =>
    request<CustomerAccount>(`/admin/customers/${id}/reactivate`, { method: 'POST', body: JSON.stringify(payload) }),
  bulkStatus: (payload: BulkCustomerStatusRequest) =>
    request<BulkCustomerStatusResponseData>('/admin/customers/bulk-status', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// MA-150/MA-119 (Inventory Service) admin inventory-management endpoints -
// see specs/portal-ui/tasks/MA/MA-48/MA-151.md section 4/6. Paths are
// '/inventory...', not '/admin/inventory...' - this spec's own section 6
// table lists the real paths as '/v1/inventory', '/v1/inventory/receive',
// etc, unlike the '/admin/customers' and '/admin/users' prefixes the two
// earlier services use.
export const inventoryApi = {
  // `pageSize` (1-500) is left to the service's default (50) unless given.
  list: (stockState?: StockState | 'All', pageSize?: number) =>
    request<ListInventoryResponseData>(
      `/inventory${queryString({ stockState: stockState === 'All' ? undefined : stockState, pageSize })}`,
      { method: 'GET' },
    ),
  getDetail: (productId: string) => request<InventoryItem>(`/inventory/${productId}`, { method: 'GET' }),
  getBatches: (productId: string) =>
    request<ListStockBatchesResponseData>(`/inventory/${productId}/batches`, { method: 'GET' }),
  // pageSize=500 - the backend's own declared max (admin_inventory_
  // handler.py's `Query(default=50, ge=1, le=500)`) - rather than its
  // default 50, so a product's full audit history loads in one call for
  // any realistic admin-adjustment/receipt volume. Not real pagination
  // (no page param, no "load more"): see InventoryDetailPage.tsx's own
  // handling of `total` for what happens on the rare product that
  // exceeds even this.
  getAuditLog: (productId: string) =>
    request<ListInventoryAuditLogResponseData>(`/inventory/${productId}/audit-log?pageSize=500`, {
      method: 'GET',
    }),
  adjust: (payload: AdjustInventoryRequest) =>
    request<InventoryItem>('/inventory', { method: 'PATCH', body: JSON.stringify(payload) }),
  setSelling: ({ productId, enabled, reason }: SetSellingRequest) =>
    request<SetSellingResponseData>(`/inventory/${productId}/selling`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled, reason }),
    }),
  receive: (payload: ReceiveStockRequest) =>
    request<ReceiveStockResponseData>('/inventory/receive', { method: 'POST', body: JSON.stringify(payload) }),
};

// MA-156 (Catalog Service) admin product/category endpoints - see
// specs/portal-ui/tasks/MA/MA-42/MA-157.md section 4/6. Client-side paths
// here stay under this app's existing '/v1/...' namespace (BASE_URL,
// matching every other API above) even though the REAL catalog service's
// routes have no /v1 prefix at all (confirmed directly from
// catalog/src/handlers/app.py's include_router() calls) - vite.config.ts's
// proxy strips it back off before forwarding to the real backend; MSW's
// mock handlers match these same '/v1/...' paths, so neither layer needs
// to know about that mismatch except the one proxy rule.
export const catalogApi = {
  // pageSize=500 - the backend's own declared max
  // (admin_catalog_handler.py's `Query(default=50, ge=1, le=500)`),
  // same "load the realistic full catalog in one call" choice as
  // inventoryApi.getAuditLog/catalogApi.getAuditLog (code review
  // finding: this was left at the backend's default 50 with no
  // override, silently truncating any catalog past that size with no
  // truncation notice, unlike every other list this app loads).
  listAdmin: (categoryId?: string, isActive?: boolean) => {
    const params = new URLSearchParams();
    if (categoryId) params.set('categoryId', categoryId);
    if (isActive !== undefined) params.set('isActive', String(isActive));
    params.set('pageSize', '500');
    return request<ListAdminProductsResponseData>(`/admin/products?${params.toString()}`, { method: 'GET' });
  },
  listCategories: () => request<CatalogCategory[]>('/categories', { method: 'GET' }),
  getProduct: (productId: string) => request<CatalogProduct>(`/products/${productId}`, { method: 'GET' }),
  // Public search: active products only (any signed-in admin).
  search: (q: string) =>
    request<{ products: CatalogProduct[] }>(`/search${queryString({ q })}`, { method: 'GET' }).then(
      (d) => d.products,
    ),
  createProduct: (payload: CreateCatalogProductRequest) =>
    request<CatalogProduct>('/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (productId: string, payload: UpdateCatalogProductRequest) =>
    request<CatalogProduct>(`/products/${productId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  // The raw file is the request body; the service stores it and sets the
  // product's imageUrl, returning the updated product.
  uploadProductImage: (productId: string, file: File) =>
    request<CatalogProduct>(`/admin/products/${productId}/image`, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
    }),
  // pageSize=500 - same "load the realistic full history in one call, not
  // true pagination" choice as inventoryApi.getAuditLog above, for the
  // identical reason (see InventoryDetailPage.tsx's own truncation-notice
  // handling, mirrored by CatalogDetailPage).
  getAuditLog: (productId: string) =>
    request<ListCatalogAuditLogResponseData>(`/products/${productId}/audit-log?pageSize=500`, {
      method: 'GET',
    }),
  createCategory: (payload: CreateCatalogCategoryRequest) =>
    request<CatalogCategory>('/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (categoryId: string, payload: UpdateCatalogCategoryRequest) =>
    request<CatalogCategory>(`/categories/${categoryId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
};

// Orders (Order service, /v1/admin/orders). Gated by the "orders" page.
export const ordersApi = {
  list: (filters: AdminOrderFilters) =>
    request<AdminPage<AdminOrder>>(`/admin/orders${queryString({ ...filters })}`, { method: 'GET' }),
  get: (orderId: string) => request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}`, { method: 'GET' }),
  cancel: (orderId: string, payload: CancelOrderRequest) =>
    request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  // Offline sales (MA-163). One Idempotency-Key per form open: a resend
  // returns the sale already recorded.
  recordOffline: (payload: RecordOfflineSaleRequest, idempotencyKey: string) =>
    request<AdminOrder>('/admin/orders/offline', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  editOffline: (orderId: string, payload: EditOfflineSaleRequest) =>
    request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}/offline`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  cancelOffline: (orderId: string, payload: OfflineCorrectionRequest) =>
    request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}/offline/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markPaid: (orderId: string, payload: MarkPaidRequest) =>
    request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}/offline/mark-paid`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markUnpaid: (orderId: string, payload: OfflineCorrectionRequest) =>
    request<AdminOrder>(`/admin/orders/${encodeURIComponent(orderId)}/offline/mark-unpaid`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// Transactions: wallet ledger entries (Wallet service) and payments
// (Payment service). Both gated by the "transactions" page.
export const walletAdminApi = {
  listTransactions: ({ types, ...rest }: WalletTransactionFilters) =>
    request<AdminPage<WalletLedgerEntry>>(
      `/admin/wallet/transactions${queryString({ ...rest, types: types?.join(',') })}`,
      { method: 'GET' },
    ),
};

export const paymentsAdminApi = {
  list: (filters: PaymentFilters) =>
    request<AdminPage<AdminPayment>>(`/admin/payments${queryString({ ...filters })}`, { method: 'GET' }),
  get: (paymentId: string) =>
    request<AdminPaymentDetail>(`/admin/payments/${encodeURIComponent(paymentId)}`, { method: 'GET' }),
};

// Customer names for Orders/Transactions rows (User service). Allowed for
// any of the customer_accounts, orders and transactions pages.
export const customerLookupApi = {
  bySubs: (subs: string[]) =>
    request<{ items: CustomerSummary[] }>(
      `/admin/customers/lookup?subs=${encodeURIComponent(subs.slice(0, 100).join(','))}`,
      { method: 'GET' },
    ),
  byMobile: (mobile: string) =>
    request<{ items: CustomerSummary[] }>(`/admin/customers/lookup?mobile=${encodeURIComponent(mobile)}`, {
      method: 'GET',
    }),
  // Name or mobile search, Active B2B customers only (offline sales, MA-165).
  searchB2b: (search: string) =>
    request<{ items: CustomerSummary[] }>(
      `/admin/customers/lookup${queryString({ search, accountType: 'B2B', status: 'Active', limit: 20 })}`,
      { method: 'GET' },
    ).then((d) => d.items),
};
