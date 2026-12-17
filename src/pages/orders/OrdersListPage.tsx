import { Link as RouterLink, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';
import Paper from '@mui/material/Paper';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Link from '@mui/material/Link';
import { OfflinePaymentStatus, OrderSource, OrderStatus } from '../../api/types';
import PaymentStatusChip from './offline/PaymentStatusChip';
import { useOrdersQuery } from './hooks';
import OrderStatusBadge from './OrderStatusBadge';
import CustomerCell from '../../components/CustomerCell';
import { useCustomerFilter, useCustomerNames } from '../../hooks/useCustomerNames';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PAGE_SIZE_OPTIONS, useClampPage, useUrlFilters } from '../../hooks/useUrlFilters';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { formatPaise } from '../../utils/money';
import { ORDER_SOURCE_LABELS, ORDER_STATUS_LABELS, REFUND_STATE_LABELS } from '../../utils/orderLabels';

const FILTER_KEYS = ['q', 'mobile', 'status', 'source', 'paymentStatus', 'from', 'to'] as const;

function itemsLabel(count: number): string {
  return count === 1 ? '1 item' : `${count} items`;
}

/** Orders: every customer's orders, newest first, filtered and paged on
 * the server. */
export default function OrdersListPage() {
  const { values, page, pageSize, setFilter, setPage, setPageSize, clearFilters, hasFilters } =
    useUrlFilters(FILTER_KEYS);
  const { search } = useLocation();
  const orderIdSearch = useDebouncedValue(values.q.trim());
  const customerFilter = useCustomerFilter(values.mobile);
  const dateRangeInvalid = Boolean(values.from && values.to && values.from > values.to);

  const { data, isLoading, isError, isFetching, refetch } = useOrdersQuery(
    {
      orderId: orderIdSearch || undefined,
      userId: customerFilter.userId,
      status: (values.status || undefined) as OrderStatus | undefined,
      source: (values.source || undefined) as OrderSource | undefined,
      // Payment status is for offline sales only (MA-166 FR-5).
      paymentStatus:
        values.source === 'OFFLINE' && values.paymentStatus
          ? (values.paymentStatus as OfflinePaymentStatus)
          : undefined,
      deliveryFrom: values.from || undefined,
      deliveryTo: values.to || undefined,
      page,
      pageSize,
    },
    customerFilter.ready && !dateRangeInvalid,
  );
  // Until the filters make sense nothing is listed (not the previous
  // results, which would look filtered when they aren't).
  const filtersInvalid = customerFilter.error || dateRangeInvalid;
  const waiting = !filtersInvalid && (!customerFilter.ready || isLoading || (isFetching && !data));
  const shown = !filtersInvalid && customerFilter.ready ? data : undefined;
  const orders = shown?.items ?? [];
  const pastTheEnd = useClampPage(shown, page, setPage);
  const customers = useCustomerNames(orders.map((o) => o.userId));
  const unpaidOnly = values.source === 'OFFLINE' && values.paymentStatus === 'UNPAID';

  function setSource(value: string) {
    setFilter('source', value);
    if (value !== 'OFFLINE') setFilter('paymentStatus', '');
  }

  function setPaymentStatus(value: string) {
    setFilter('paymentStatus', value);
    // Open credit: unpaid sales that weren't cancelled.
    if (value === 'UNPAID') setFilter('status', 'CONFIRMED');
  }

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Typography variant="h1" component="h1">
          Orders
        </Typography>
        <Button variant="contained" component={RouterLink} to="/orders/offline/new">
          Record offline sale
        </Button>
      </Stack>

      <Stack direction="row" spacing={2} useFlexGap sx={{ mb: 3, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <TextField
          label="Order ID"
          placeholder="Search by order ID"
          size="small"
          value={values.q}
          onChange={(e) => setFilter('q', e.target.value)}
          sx={{ minWidth: 220 }}
        />
        <TextField
          label="Customer mobile"
          size="small"
          value={values.mobile}
          onChange={(e) => setFilter('mobile', e.target.value)}
          error={customerFilter.error}
          helperText={customerFilter.helperText}
          sx={{ minWidth: 200 }}
        />
        <TextField
          select
          label="Status"
          size="small"
          value={values.status}
          onChange={(e) => setFilter('status', e.target.value)}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">All</MenuItem>
          {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Type"
          size="small"
          value={values.source}
          onChange={(e) => setSource(e.target.value)}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">All</MenuItem>
          {Object.entries(ORDER_SOURCE_LABELS).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        {values.source === 'OFFLINE' && (
          <TextField
            select
            label="Payment"
            size="small"
            value={values.paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            sx={{ minWidth: 140 }}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="UNPAID">Unpaid</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
          </TextField>
        )}
        <TextField
          label="Delivery from"
          type="date"
          size="small"
          value={values.from}
          onChange={(e) => setFilter('from', e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="Delivery to"
          type="date"
          size="small"
          value={values.to}
          onChange={(e) => setFilter('to', e.target.value)}
          error={dateRangeInvalid}
          helperText={dateRangeInvalid ? 'Must be on or after "Delivery from".' : null}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        {hasFilters && (
          <Button onClick={clearFilters} sx={{ mt: 0.5 }}>
            Clear filters
          </Button>
        )}
      </Stack>

      {filtersInvalid && <Alert severity="info">Correct the filters above to see orders.</Alert>}

      {waiting && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading orders…</Typography>
        </Box>
      )}

      {isError && !filtersInvalid && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          Something went wrong. Try again.
        </Alert>
      )}

      {shown && !isError && !pastTheEnd && orders.length === 0 && (
        <Alert severity="info">{hasFilters ? 'No orders match your filters.' : 'No orders yet.'}</Alert>
      )}

      {unpaidOnly && shown && !isError && (
        <Typography sx={{ mb: 2, fontWeight: 600 }}>
          {shown.total} unpaid {shown.total === 1 ? 'sale' : 'sales'} · {formatPaise(shown.totalAmountPaise ?? 0)}
        </Typography>
      )}

      {shown && !isError && orders.length > 0 && (
        <TableContainer component={Paper} sx={{ overflowX: 'auto', opacity: isFetching ? 0.6 : 1 }}>
          {/* The table fits the page width: cells wrap, with tighter side
              padding. Order IDs have no spaces (ord_ + 32 hex), so they break
              anywhere; short values (item count, amount) stay in one piece. */}
          <Table
            aria-label="Orders"
            sx={{
              '& th, & td': { px: 1 },
              '& td:first-of-type': { wordBreak: 'break-all', minWidth: 100 },
              '& td:nth-of-type(4), & td:nth-of-type(5)': { whiteSpace: 'nowrap' },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell component="th" scope="col">Order ID</TableCell>
                <TableCell component="th" scope="col">Customer</TableCell>
                <TableCell component="th" scope="col">Type</TableCell>
                <TableCell component="th" scope="col">Items</TableCell>
                <TableCell component="th" scope="col" align="right">Amount</TableCell>
                <TableCell component="th" scope="col">Delivery Date</TableCell>
                <TableCell component="th" scope="col">Status</TableCell>
                <TableCell component="th" scope="col">Placed</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.orderId} hover>
                  <TableCell>
                    <Link
                      component={RouterLink}
                      to={`/orders/${order.orderId}`}
                      state={{ listSearch: search }}
                      sx={{ fontFamily: 'monospace' }}
                    >
                      {order.orderId}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <CustomerCell userId={order.userId} customers={customers} />
                  </TableCell>
                  <TableCell>{ORDER_SOURCE_LABELS[order.source]}</TableCell>
                  <TableCell>{itemsLabel(order.items.length)}</TableCell>
                  <TableCell align="right">{formatPaise(order.amountPaise)}</TableCell>
                  <TableCell>{formatDate(order.deliveryDate)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <OrderStatusBadge status={order.status} />
                      {order.source === 'OFFLINE' && order.paymentStatus === 'UNPAID' && (
                        <PaymentStatusChip status="UNPAID" />
                      )}
                    </Stack>
                    {order.refundState && order.refundState !== 'NOT_REQUIRED' && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {REFUND_STATE_LABELS[order.refundState]}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{formatDateTime(order.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            component="div"
            count={shown.total}
            page={page - 1}
            rowsPerPage={pageSize}
            rowsPerPageOptions={PAGE_SIZE_OPTIONS}
            onPageChange={(_, next) => setPage(next + 1)}
            onRowsPerPageChange={(e) => setPageSize(Number(e.target.value))}
          />
        </TableContainer>
      )}
    </Box>
  );
}
