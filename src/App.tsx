import { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from './pages/login/LoginPage';
import TwoFactorPage from './pages/login/TwoFactorPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import AdminUsersPage from './pages/admin-users/AdminUsersPage';
import RolesPage from './pages/roles/RolesPage';
import CustomerAccountsPage from './pages/customer-accounts/CustomerAccountsPage';
import CustomerDetailPage from './pages/customer-accounts/CustomerDetailPage';
import InventoryListPage from './pages/inventory/InventoryListPage';
import InventoryDetailPage from './pages/inventory/InventoryDetailPage';
import CatalogListPage from './pages/catalog/CatalogListPage';
import CatalogCreatePage from './pages/catalog/CatalogCreatePage';
import CatalogDetailPage from './pages/catalog/CatalogDetailPage';
import CategoriesPage from './pages/catalog/CategoriesPage';
import OrdersListPage from './pages/orders/OrdersListPage';
import OrderDetailPage from './pages/orders/OrderDetailPage';
import RecordOfflineSalePage from './pages/orders/offline/RecordOfflineSalePage';
import EditOfflineSalePage from './pages/orders/offline/EditOfflineSalePage';
import TransactionsPage from './pages/transactions/TransactionsPage';
import ForbiddenPage from './pages/forbidden/ForbiddenPage';
import AppLayout from './components/layout/AppLayout';
import { PageKey } from './api/types';
import { RequireAuth, RequirePage, RequireSuperAdmin } from './routes/guards';

/** Each route is gated by a portal page; which roles have that page is set
 * on the Roles & Access screen. The same page check runs server-side on
 * every API behind it, so this is UX, never the security boundary. */
const PAGE_ROUTES: { path: string; page: PageKey; element: ReactNode }[] = [
  { path: '/admin-users', page: 'users', element: <AdminUsersPage /> },
  { path: '/roles', page: 'roles', element: <RolesPage /> },
  { path: '/customer-accounts', page: 'customer_accounts', element: <CustomerAccountsPage /> },
  { path: '/customer-accounts/:id', page: 'customer_accounts', element: <CustomerDetailPage /> },
  { path: '/inventory', page: 'inventory', element: <InventoryListPage /> },
  { path: '/inventory/:productId', page: 'inventory', element: <InventoryDetailPage /> },
  { path: '/catalog', page: 'catalog', element: <CatalogListPage /> },
  { path: '/catalog/categories', page: 'catalog', element: <CategoriesPage /> },
  { path: '/catalog/new', page: 'catalog', element: <CatalogCreatePage /> },
  { path: '/catalog/:productId', page: 'catalog', element: <CatalogDetailPage /> },
  { path: '/orders', page: 'orders', element: <OrdersListPage /> },
  // Before /orders/:orderId, which would match "offline" as an id.
  { path: '/orders/offline/new', page: 'orders', element: <RecordOfflineSalePage /> },
  {
    path: '/orders/:orderId/offline/edit',
    page: 'orders',
    element: (
      <RequireSuperAdmin>
        <EditOfflineSalePage />
      </RequireSuperAdmin>
    ),
  },
  { path: '/orders/:orderId', page: 'orders', element: <OrderDetailPage /> },
  { path: '/transactions', page: 'transactions', element: <TransactionsPage /> },
];

export default function App() {
  return (
    <Routes>
      {/* Unauthenticated route group */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login/2fa" element={<TwoFactorPage />} />

      {/* Authenticated route group */}
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/403" element={<ForbiddenPage />} />
        {PAGE_ROUTES.map(({ path, page, element }) => (
          <Route key={path} path={path} element={<RequirePage page={page}>{element}</RequirePage>} />
        ))}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
