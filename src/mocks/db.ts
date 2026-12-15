import {
  CustomerAddress,
  ProfileChange,
  AdminRoleDefinition,
  AdminUser,
  PageKey,
  PageOption,
  SUPER_ADMIN_ROLE,
  CatalogAuditLogEntry,
  CatalogCategory,
  CatalogProduct,
  CustomerAccount,
  CustomerStatusHistoryEntry,
  InventoryAuditLogEntry,
  StockBatch,
} from '../api/types';

export const MOCK_PASSWORD = 'Passw0rd!';
export const MOCK_TOTP_CODE = '123456';

/** In-memory admin directory for MSW. Reset on page reload — this is a dev/test
 * mock only, per the constraint not to call or expect a live backend. */
const SEEDED_AT = '2026-09-01T00:00:00.000Z';

export let adminUsers: AdminUser[] = [
  {
    id: 'admin-1',
    name: 'Sunita Rao',
    email: 'superadmin@freshoza.in',
    roles: ['SuperAdmin'],
    status: 'Active',
    lastLoginAt: '2026-09-14T09:12:00.000Z',
    ipAllowlist: [],
    maxConcurrentSessions: null,
    createdBy: null,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  },
  {
    id: 'admin-2',
    name: 'Vikram Shah',
    email: 'ops@freshoza.in',
    roles: ['Ops'],
    status: 'Active',
    lastLoginAt: '2026-09-15T08:03:00.000Z',
    ipAllowlist: [],
    maxConcurrentSessions: null,
    createdBy: 'admin-1',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  },
  {
    id: 'admin-3',
    name: 'Priya Nair',
    email: 'finance@freshoza.in',
    roles: ['Finance'],
    status: 'Active',
    lastLoginAt: null,
    ipAllowlist: [],
    maxConcurrentSessions: null,
    createdBy: 'admin-1',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  },
  {
    id: 'admin-4',
    name: 'Arjun Mehta',
    email: 'support@freshoza.in',
    roles: ['Support'],
    status: 'Pending',
    lastLoginAt: null,
    ipAllowlist: [],
    maxConcurrentSessions: null,
    createdBy: 'admin-1',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  },
  {
    id: 'admin-5',
    name: 'Divya Iyer',
    email: 'marketing@freshoza.in',
    roles: ['Marketing'],
    status: 'Deactivated',
    lastLoginAt: '2026-08-01T11:45:00.000Z',
    ipAllowlist: [],
    maxConcurrentSessions: null,
    createdBy: 'admin-1',
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  },
];

export function resetAdminUsers(next: AdminUser[]) {
  adminUsers = next;
}

export function findByEmail(email: string): AdminUser | undefined {
  return adminUsers.find((a) => a.email.toLowerCase() === email.toLowerCase());
}

export function findById(id: string): AdminUser | undefined {
  return adminUsers.find((a) => a.id === id);
}

let idCounter = adminUsers.length + 1;
export function nextId(): string {
  return `admin-${idCounter++}`;
}

/** Mirrors identity-auth's page catalog (admin_models.py ASSIGNABLE_PAGES). */
export const ASSIGNABLE_PAGE_OPTIONS: PageOption[] = [
  { key: 'customer_accounts', label: 'Customer Accounts' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'catalog', label: 'Catalog' },
  { key: 'orders', label: 'Orders' },
  { key: 'transactions', label: 'Transactions' },
];
const ALL_PAGES: PageKey[] = [...ASSIGNABLE_PAGE_OPTIONS.map((p) => p.key), 'users', 'roles'];

/** In-memory roles, seeded like migration 0003. `userCount` is computed on
 * read (see withUserCount), never stored. */
export let adminRoles: AdminRoleDefinition[] = [
  { id: 'role-superadmin', name: SUPER_ADMIN_ROLE, description: 'Full access, including user and role management', isSystem: true, pages: [], userCount: 0, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
  { id: 'role-ops', name: 'Ops', description: 'Day-to-day operations', isSystem: false, pages: ['customer_accounts', 'inventory', 'catalog', 'orders', 'transactions'], userCount: 0, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
  { id: 'role-finance', name: 'Finance', description: null, isSystem: false, pages: [], userCount: 0, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
  { id: 'role-support', name: 'Support', description: null, isSystem: false, pages: [], userCount: 0, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
  { id: 'role-marketing', name: 'Marketing', description: null, isSystem: false, pages: [], userCount: 0, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
];

export function resetAdminRoles(next: AdminRoleDefinition[]) {
  adminRoles = next;
}

export function findRoleByName(name: string): AdminRoleDefinition | undefined {
  return adminRoles.find((r) => r.name.toLowerCase() === name.toLowerCase());
}

export function withUserCount(role: AdminRoleDefinition): AdminRoleDefinition {
  const lower = role.name.toLowerCase();
  return {
    ...role,
    pages: role.isSystem ? ASSIGNABLE_PAGE_OPTIONS.map((p) => p.key) : role.pages,
    userCount: adminUsers.filter((u) => u.roles.some((r) => r.toLowerCase() === lower)).length,
  };
}

/** Same rule as identity-auth's resolve_pages: every page for SuperAdmin,
 * else the union of the admin's roles' pages, in catalog order. */
export function pagesForAdmin(admin: AdminUser): PageKey[] {
  if (admin.roles.includes(SUPER_ADMIN_ROLE)) return ALL_PAGES;
  const granted = new Set(admin.roles.flatMap((name) => findRoleByName(name)?.pages ?? []));
  return ASSIGNABLE_PAGE_OPTIONS.map((p) => p.key).filter((k) => granted.has(k));
}

let roleIdCounter = 1;
export function nextRoleId(): string {
  return `role-custom-${roleIdCounter++}`;
}

/**
 * In-memory customer-account directory for MSW (MA-141 §12). Reset on page
 * reload — dev/test mock only, same constraint as adminUsers above. Seeded
 * with a realistic mix of Active/Suspended/Deactivated and B2C/B2B so the
 * list, detail history, and state-aware action menu are all demoable
 * without any manual setup.
 */
export const customerAccounts: CustomerAccount[] = [
  {
    id: 'customer-1',
    name: 'Priya Sharma',
    mobile: '+91-98765-43210',
    email: 'priya.sharma@example.com',
    accountType: 'B2C',
    status: 'Active',
    statusReason: null,
    lastStatusChangeAt: null,
  },
  {
    id: 'customer-2',
    name: 'Rohan Enterprises',
    mobile: '+91-98220-11223',
    email: 'accounts@rohanenterprises.example',
    accountType: 'B2B',
    status: 'Active',
    statusReason: null,
    lastStatusChangeAt: null,
  },
  {
    id: 'customer-3',
    name: 'Ananya Iyer',
    mobile: '+91-99870-11234',
    email: 'ananya.iyer@example.com',
    accountType: 'B2C',
    status: 'Suspended',
    statusReason: 'Repeated failed payment attempts',
    lastStatusChangeAt: '2026-09-20T10:15:00.000Z',
  },
  {
    id: 'customer-4',
    name: 'Karthik Traders',
    mobile: '+91-90000-22334',
    email: 'ops@karthiktraders.example',
    accountType: 'B2B',
    status: 'Suspended',
    statusReason: 'KYC re-verification pending',
    lastStatusChangeAt: '2026-09-22T14:30:00.000Z',
  },
  {
    id: 'customer-5',
    name: 'Meera Nair',
    mobile: '+91-98765-00011',
    email: 'meera.nair@example.com',
    accountType: 'B2C',
    status: 'Deactivated',
    statusReason: 'Customer requested account closure',
    lastStatusChangeAt: '2026-09-10T09:00:00.000Z',
  },
  {
    id: 'customer-6',
    name: 'Suresh Babu',
    mobile: '+91-99900-88771',
    email: 'suresh.babu@example.com',
    accountType: 'B2C',
    status: 'Deactivated',
    statusReason: 'Fraud investigation',
    lastStatusChangeAt: '2026-09-25T11:45:00.000Z',
  },
];

/** Keyed by customer id, each entry's array stored newest-first (already
 * reverse-chronological, per FR-3) so appendCustomerHistory below only
 * ever needs to unshift. */
export const customerStatusHistory: Record<string, CustomerStatusHistoryEntry[]> = {
  'customer-3': [
    {
      previousStatus: 'Active',
      newStatus: 'Suspended',
      reason: 'Repeated failed payment attempts',
      effectiveFrom: '2026-10-20',
      actorAdminId: 'admin-2',
      createdAt: '2026-09-20T10:15:00.000Z',
    },
  ],
  'customer-4': [
    {
      previousStatus: 'Active',
      newStatus: 'Suspended',
      reason: 'KYC re-verification pending',
      effectiveFrom: '2026-10-10',
      actorAdminId: 'admin-1',
      createdAt: '2026-09-22T14:30:00.000Z',
    },
  ],
  'customer-5': [
    {
      previousStatus: 'Active',
      newStatus: 'Deactivated',
      reason: 'Customer requested account closure',
      effectiveFrom: null,
      actorAdminId: 'admin-2',
      createdAt: '2026-09-10T09:00:00.000Z',
    },
  ],
  'customer-6': [
    {
      previousStatus: 'Suspended',
      newStatus: 'Deactivated',
      reason: 'Fraud investigation',
      effectiveFrom: null,
      actorAdminId: 'admin-1',
      createdAt: '2026-09-25T11:45:00.000Z',
    },
    {
      previousStatus: 'Active',
      newStatus: 'Suspended',
      reason: 'Suspicious transaction pattern flagged',
      effectiveFrom: '2026-09-30',
      actorAdminId: 'admin-1',
      createdAt: '2026-09-18T08:20:00.000Z',
    },
  ],
};

export function findCustomerById(id: string): CustomerAccount | undefined {
  return customerAccounts.find((c) => c.id === id);
}

/** Mock saved addresses (default first). Customers not listed have none. */
const customerAddresses: Record<string, CustomerAddress[]> = {
  'customer-1': [
    {
      id: 'address-1', lines: ['Flat 4B, Sunrise Apartments', '12 MG Road'], landmark: 'Opposite City Mall',
      city: 'Bengaluru', state: 'Karnataka', pincode: '560001', lat: 12.9716, lng: 77.5946, isDefault: true,
    },
    {
      id: 'address-2', lines: ['3rd Floor, Tech Park', 'Outer Ring Road'], landmark: null,
      city: 'Bengaluru', state: 'Karnataka', pincode: '560103', lat: 12.9352, lng: 77.6974, isDefault: false,
    },
  ],
  'customer-5': [
    {
      id: 'address-4', lines: ['7 Marine Drive'], landmark: 'Near Gateway Hotel',
      city: 'Kochi', state: 'Kerala', pincode: '682031', lat: 9.9816, lng: 76.2756, isDefault: true,
    },
  ],
  'customer-2': [
    {
      id: 'address-3', lines: ['22 Park Street'], landmark: null,
      city: 'Kolkata', state: 'West Bengal', pincode: '700016', lat: 22.5535, lng: 88.3525, isDefault: true,
    },
  ],
};

const customerProfileHistory: Record<string, ProfileChange[]> = {
  'customer-5': [
    {
      id: 'change-2', field: 'address', changeType: 'UPDATED', addressId: 'address-4',
      oldValue: {
        lines: ['7 Marine Drv'], landmark: null, city: 'Kochi', state: 'Kerala', pincode: '682031',
        lat: 9.9816, lng: 76.2756, isDefault: true,
      },
      newValue: {
        lines: ['7 Marine Drive'], landmark: 'Near Gateway Hotel', city: 'Kochi', state: 'Kerala', pincode: '682031',
        lat: 9.9816, lng: 76.2756, isDefault: true,
      },
      changedAt: '2026-11-20T09:30:00.000Z',
    },
    {
      id: 'change-1', field: 'name', changeType: 'UPDATED', addressId: null,
      oldValue: { value: 'Meera N' }, newValue: { value: 'Meera Nair' },
      changedAt: '2026-11-18T14:05:00.000Z',
    },
  ],
};

export function getCustomerProfileHistory(id: string): ProfileChange[] {
  return customerProfileHistory[id] ?? [];
}

export function setCustomerAddresses(id: string, addresses: CustomerAddress[]) {
  customerAddresses[id] = addresses;
}

export function getCustomerAddresses(id: string): CustomerAddress[] {
  return customerAddresses[id] ?? [];
}

export function getCustomerHistory(id: string): CustomerStatusHistoryEntry[] {
  return customerStatusHistory[id] ?? [];
}

export function appendCustomerHistory(id: string, entry: CustomerStatusHistoryEntry) {
  customerStatusHistory[id] = [entry, ...(customerStatusHistory[id] ?? [])];
}

let customerIdCounter = customerAccounts.length + 1;
export function nextCustomerId(): string {
  return `customer-${customerIdCounter++}`;
}

/**
 * In-memory inventory directory for MSW (MA-151 section 12). Reset on page
 * reload - dev/test mock only, same constraint as the directories above.
 * `onHand`/`reserved` are the only mutable source-of-truth fields; FR-2's
 * `available`/`stockState` are always DERIVED (see
 * utils/inventoryAdjustment.ts's computeAvailable/computeStockState) from
 * onHand/reserved/batches rather than stored and kept in sync by hand -
 * storing them separately is exactly the kind of drift MA-141's own
 * `statusHistory` field-name mismatch (see types.ts's docstring) warns
 * against repeating.
 *
 * Seeded with a deliberate mix of states so every FR-2 filter value and
 * every FR-3 edge case (section 9) is demoable without any manual setup:
 *   - product-1: healthy IN_STOCK, 3 batches, 2 audit entries (ADJUST + RECEIVE)
 *   - product-2: OUT_OF_STOCK, ZERO batches and ZERO audit history - the
 *     "freshly provisioned" empty-state edge case (section 9)
 *   - product-3: AVAILABLE_FROM - fully received (onHand=80) but its one
 *     batch's availableFrom is in the future, so available=0
 *   - product-4: IN_STOCK, 2 batches with different expiry dates (to
 *     exercise FR-3's oldest-expiry-first ordering) and 2 audit entries
 *   - product-5: IN_STOCK but tight - on_hand=100, reserved=90,
 *     available=10, the exact figures from spec section 10's third E2E
 *     scenario (adjustment rejected for driving `available` negative)
 */
export interface InventoryRecord {
  productId: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  /** Selling switch; absent = on. */
  sellingEnabled?: boolean;
}

export const inventoryRecords: InventoryRecord[] = [
  { productId: 'product-1', onHand: 500, reserved: 50, lowStockThreshold: 100 },
  { productId: 'product-2', onHand: 0, reserved: 0, lowStockThreshold: 50 },
  { productId: 'product-3', onHand: 80, reserved: 0, lowStockThreshold: 30 },
  { productId: 'product-4', onHand: 120, reserved: 20, lowStockThreshold: 20 },
  { productId: 'product-5', onHand: 100, reserved: 90, lowStockThreshold: 50 },
];

export const stockBatches: Record<string, StockBatch[]> = {
  'product-1': [
    { batchId: 'batch-1a', quantity: 150, expiryDate: '2026-10-20', availableFrom: null, receivedAt: '2026-09-20T08:00:00.000Z' },
    { batchId: 'batch-1b', quantity: 200, expiryDate: '2026-11-15', availableFrom: null, receivedAt: '2026-09-10T08:00:00.000Z' },
    { batchId: 'batch-1c', quantity: 150, expiryDate: '2026-12-01', availableFrom: null, receivedAt: '2026-09-25T08:00:00.000Z' },
  ],
  // product-2: no batches - freshly provisioned, zero-batches edge case.
  'product-3': [
    { batchId: 'batch-3a', quantity: 80, expiryDate: '2027-01-15', availableFrom: '2026-10-20', receivedAt: '2026-09-29T09:00:00.000Z' },
  ],
  'product-4': [
    { batchId: 'batch-4a', quantity: 70, expiryDate: '2026-10-25', availableFrom: null, receivedAt: '2026-09-18T07:00:00.000Z' },
    { batchId: 'batch-4b', quantity: 50, expiryDate: '2026-11-05', availableFrom: null, receivedAt: '2026-09-22T07:00:00.000Z' },
  ],
  'product-5': [
    { batchId: 'batch-5a', quantity: 100, expiryDate: '2026-10-30', availableFrom: null, receivedAt: '2026-09-20T08:00:00.000Z' },
  ],
};

/** Keyed by productId, each entry's array stored newest-first (already
 * reverse-chronological, per FR-3) so appendProductAuditEntry below only
 * ever needs to unshift - same convention as customerStatusHistory above. */
export const inventoryAuditLog: Record<string, InventoryAuditLogEntry[]> = {
  'product-1': [
    {
      actionType: 'ADJUST',
      previousOnHand: 520,
      newOnHand: 500,
      quantityDelta: -20,
      reason: 'Spoilage - damaged during transit',
      actorAdminId: 'admin-2',
      createdAt: '2026-09-28T10:00:00.000Z',
    },
    {
      actionType: 'RECEIVE',
      previousOnHand: 370,
      newOnHand: 520,
      quantityDelta: 150,
      reason: null,
      actorAdminId: 'admin-2',
      createdAt: '2026-09-25T08:05:00.000Z',
    },
  ],
  // product-2: no audit history - zero-history edge case.
  'product-3': [
    {
      actionType: 'RECEIVE',
      previousOnHand: 0,
      newOnHand: 80,
      quantityDelta: 80,
      reason: null,
      actorAdminId: 'admin-1',
      createdAt: '2026-09-29T09:00:05.000Z',
    },
  ],
  'product-4': [
    {
      actionType: 'RECEIVE',
      previousOnHand: 50,
      newOnHand: 120,
      quantityDelta: 70,
      reason: null,
      actorAdminId: 'admin-2',
      createdAt: '2026-09-18T07:05:00.000Z',
    },
    {
      actionType: 'ADJUST',
      previousOnHand: 55,
      newOnHand: 50,
      quantityDelta: -5,
      reason: 'Count correction after stocktake',
      actorAdminId: 'admin-1',
      createdAt: '2026-09-15T12:00:00.000Z',
    },
  ],
  'product-5': [
    {
      actionType: 'RECEIVE',
      previousOnHand: 0,
      newOnHand: 100,
      quantityDelta: 100,
      reason: null,
      actorAdminId: 'admin-2',
      createdAt: '2026-09-20T08:00:05.000Z',
    },
  ],
};

export function findInventoryRecord(productId: string): InventoryRecord | undefined {
  return inventoryRecords.find((p) => p.productId === productId);
}

export function getProductBatches(productId: string): StockBatch[] {
  return stockBatches[productId] ?? [];
}

export function appendProductBatch(productId: string, batch: StockBatch) {
  stockBatches[productId] = [...(stockBatches[productId] ?? []), batch];
}

export function getProductAuditLog(productId: string): InventoryAuditLogEntry[] {
  return inventoryAuditLog[productId] ?? [];
}

export function appendProductAuditEntry(productId: string, entry: InventoryAuditLogEntry) {
  inventoryAuditLog[productId] = [entry, ...(inventoryAuditLog[productId] ?? [])];
}

let batchIdCounter = 100;
export function nextBatchId(): string {
  return `batch-${batchIdCounter++}`;
}

/**
 * In-memory catalog directory for MSW (MA-157). Reset on page reload -
 * dev/test mock only, same constraint as the directories above.
 *
 * Seeded with a deliberate mix so every FR-2 filter value and FR-4 edit
 * field is demoable without any manual setup:
 *   - catalog-product-1: active, has priceB2b/hsnCode/taxRate/tag all
 *     set, and a two-entry audit history (CREATE + an UPDATE that
 *     changed only price) - the "fully detailed" product
 *   - catalog-product-2: active, minimal optional fields (all null) -
 *     the "freshly created, nothing extra" edge case
 *   - catalog-product-3: INACTIVE - FR-2's "still visible to the admin
 *     list, de-emphasized" case and FR-4's deactivate-toggle starting
 *     state
 *   - catalog-product-4/5: active, spread across a second category, so
 *     the categoryId filter has something real to narrow down
 */
export const catalogCategories: CatalogCategory[] = [
  { id: 'cat-milk', name: 'Fresh Milk', iconName: 'milk', sortOrder: 0 },
  { id: 'cat-curd', name: 'Yogurt & Curd', iconName: 'curd', sortOrder: 1 },
];

export const catalogProducts: CatalogProduct[] = [
  {
    id: 'catalog-product-1',
    categoryId: 'cat-milk',
    name: 'Cow Milk',
    description: 'Farm-fresh cow milk, pasteurized daily.',
    unit: '1L Bottle',
    price: 68,
    priceB2b: 60,
    imageUrl: null,
    tag: 'Bestseller',
    subscriptionEligible: true,
    isVeg: true,
    isOrganic: false,
    stockState: 'IN_STOCK',
    availableFrom: null,
    isActive: true,
    hsnCode: '0401',
    taxRate: 5,
  },
  {
    id: 'catalog-product-2',
    categoryId: 'cat-milk',
    name: 'Buffalo Milk',
    description: 'Rich, creamy buffalo milk.',
    unit: '1L Pouch',
    price: 84,
    priceB2b: null,
    imageUrl: null,
    tag: null,
    subscriptionEligible: true,
    isVeg: true,
    isOrganic: false,
    stockState: 'IN_STOCK',
    availableFrom: null,
    isActive: true,
    hsnCode: null,
    taxRate: null,
  },
  {
    id: 'catalog-product-3',
    categoryId: 'cat-milk',
    name: 'Low Fat Milk',
    description: 'Toned, lower-fat milk.',
    unit: '500ml Pouch',
    price: 32,
    priceB2b: null,
    imageUrl: null,
    tag: null,
    subscriptionEligible: false,
    isVeg: true,
    isOrganic: false,
    stockState: 'OUT_OF_STOCK',
    availableFrom: null,
    isActive: false,
    hsnCode: null,
    taxRate: null,
  },
  {
    id: 'catalog-product-4',
    categoryId: 'cat-curd',
    name: 'Set Curd',
    description: 'Thick, set-style curd.',
    unit: '400g Cup',
    price: 45,
    priceB2b: null,
    imageUrl: null,
    tag: 'New',
    subscriptionEligible: false,
    isVeg: true,
    isOrganic: true,
    stockState: 'IN_STOCK',
    availableFrom: null,
    isActive: true,
    hsnCode: '0403',
    taxRate: 5,
  },
  {
    id: 'catalog-product-5',
    categoryId: 'cat-curd',
    name: 'Greek Yogurt',
    description: 'High-protein strained yogurt.',
    unit: '200g Cup',
    price: 95,
    priceB2b: null,
    imageUrl: null,
    tag: null,
    subscriptionEligible: false,
    isVeg: true,
    isOrganic: false,
    stockState: 'IN_STOCK',
    availableFrom: null,
    isActive: true,
    hsnCode: null,
    taxRate: null,
  },
];

/** Keyed by product id, each entry's array stored newest-first (already
 * reverse-chronological) so appendCatalogAuditEntry below only ever needs
 * to unshift - same convention as inventoryAuditLog above. */
export const catalogAuditLog: Record<string, CatalogAuditLogEntry[]> = {
  'catalog-product-1': [
    {
      id: 'catalog-audit-2',
      productId: 'catalog-product-1',
      adminId: 'admin-2',
      action: 'UPDATE',
      previousValue: { price: 65 },
      newValue: { price: 68 },
      reason: 'Seasonal price adjustment',
      createdAt: '2026-09-28T10:00:00.000Z',
    },
    {
      id: 'catalog-audit-1',
      productId: 'catalog-product-1',
      adminId: 'admin-1',
      action: 'CREATE',
      previousValue: null,
      newValue: {
        categoryId: 'cat-milk',
        name: 'Cow Milk',
        price: 65,
        isActive: true,
      },
      reason: 'Initial catalog setup',
      createdAt: '2026-09-01T08:00:00.000Z',
    },
  ],
  // catalog-product-3: INACTIVE, but no audit entry for the deactivation
  // itself in this seed (the real action is exercised live via the
  // deactivate E2E scenario instead of pre-seeded here).
};

export function findCatalogProduct(productId: string): CatalogProduct | undefined {
  return catalogProducts.find((p) => p.id === productId);
}

/** Names for the seeded inventory products. In the real system an
 * inventory productId IS a catalog product id; the mock inventory uses its
 * own ids (product-1...), so GET /v1/products/:id answers for them from
 * here — enough for screens that only need the name. */
export const inventoryProductNames: Record<string, string> = {
  'product-1': 'Cow Milk 1L',
  'product-2': 'Buffalo Milk 500ml',
  'product-3': 'Fresh Paneer 200g',
  'product-4': 'Set Curd 400g',
  'product-5': 'Toned Milk 500ml',
};

export function findCatalogCategory(categoryId: string): CatalogCategory | undefined {
  return catalogCategories.find((c) => c.id === categoryId);
}

export function getCatalogAuditLog(productId: string): CatalogAuditLogEntry[] {
  return catalogAuditLog[productId] ?? [];
}

export function appendCatalogAuditEntry(productId: string, entry: CatalogAuditLogEntry) {
  catalogAuditLog[productId] = [entry, ...(catalogAuditLog[productId] ?? [])];
}

let catalogProductIdCounter = catalogProducts.length + 1;
export function nextCatalogProductId(): string {
  return `catalog-product-${catalogProductIdCounter++}`;
}

let catalogCategoryIdCounter = catalogCategories.length + 1;
export function nextCatalogCategoryId(): string {
  return `cat-${catalogCategoryIdCounter++}`;
}

let catalogAuditIdCounter = 3;
export function nextCatalogAuditId(): string {
  return `catalog-audit-${catalogAuditIdCounter++}`;
}
