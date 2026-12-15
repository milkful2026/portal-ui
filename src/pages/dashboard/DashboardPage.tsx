import { ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { PageKey } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { istDaysAgo } from '../../utils/dashboardMetrics';
import CustomersWidget from './widgets/CustomersWidget';
import OrdersWidget from './widgets/OrdersWidget';
import PaymentsWidget from './widgets/PaymentsWidget';
import StockAlertsWidget from './widgets/StockAlertsWidget';

/** Landing page for every signed-in admin. Each widget summarises one
 * portal page and shows only if the admin's roles grant that page — the
 * same rule as the menu, and the APIs behind each widget enforce it
 * server-side. The "Welcome, {name}" greeting lives in the header
 * (AppLayout). */
export default function DashboardPage() {
  const { hasPage } = useAuth();
  const today = istDaysAgo(0);

  const widgets: { page: PageKey; key: string; element: ReactNode }[] = [
    { page: 'orders', key: 'orders', element: <OrdersWidget today={today} /> },
    { page: 'transactions', key: 'payments', element: <PaymentsWidget today={today} /> },
    { page: 'inventory', key: 'stock', element: <StockAlertsWidget /> },
    { page: 'customer_accounts', key: 'customers', element: <CustomersWidget /> },
  ];
  const visible = widgets.filter((w) => hasPage(w.page));

  return (
    <Box>
      <Typography variant="h5" component="h1" sx={{ mb: 0.5 }}>
        Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {new Date(`${today}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        {' · '}updates every minute
      </Typography>
      {visible.length === 0 ? (
        <Alert severity="info">Nothing to show here for your role yet. Use the menu to get to your pages.</Alert>
      ) : (
        // Fixed column counts with a minimum width, not auto-fill: the page
        // body (index.css) sizes the content area to its content, so an
        // auto-fill grid would collapse to a single column.
        <Box
          sx={{
            display: 'grid',
            gap: 3,
            gridTemplateColumns: {
              xs: '1fr',
              md: 'repeat(2, minmax(300px, 1fr))',
              xl: 'repeat(4, minmax(280px, 1fr))',
            },
          }}
        >
          {visible.map((w) => (
            <Box key={w.key}>{w.element}</Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
