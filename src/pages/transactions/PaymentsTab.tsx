import { useState } from 'react';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import { PaymentSortKey, PaymentStatus } from '../../api/types';
import CustomerCell from '../../components/CustomerCell';
import ListStates from '../../components/ListStates';
import SortHeader from '../../components/SortHeader';
import { useCustomerFilter, useCustomerNames } from '../../hooks/useCustomerNames';
import { PAGE_SIZE_OPTIONS, useClampPage, useUrlFilters } from '../../hooks/useUrlFilters';
import { formatDateTime } from '../../utils/formatters';
import { formatPaise } from '../../utils/money';
import { PAYMENT_STATUS_LABELS } from '../../utils/orderLabels';
import { SortState } from '../../utils/tableSort';
import { usePaymentsQuery } from './hooks';
import PaymentDetailDialog from './PaymentDetailDialog';
import PaymentStatusBadge from './PaymentStatusBadge';
import TransactionFilters from './TransactionFilters';

const FILTER_KEYS = ['mobile', 'status', 'from', 'to'] as const;

const SORT_KEYS: readonly PaymentSortKey[] = ['createdAt', 'method', 'amountPaise', 'status'];
const DEFAULT_SORT: SortState<PaymentSortKey> = { key: 'createdAt', direction: 'desc' };

/** Online payments (wallet recharges through Razorpay), newest first
 * unless a column header picks another sort. The server sorts, so the
 * order runs across every page, not just the one shown. */
export default function PaymentsTab() {
  const {
    values, page, pageSize, setFilter, setPage, setPageSize, clearFilters, hasFilters, sortKey, sortDir, setSort,
  } = useUrlFilters(FILTER_KEYS);
  const sort: SortState<PaymentSortKey> = SORT_KEYS.includes(sortKey as PaymentSortKey)
    ? { key: sortKey as PaymentSortKey, direction: sortDir || 'desc' }
    : DEFAULT_SORT;
  const onSort = (next: SortState<PaymentSortKey>) => setSort(next.key, next.direction);
  const customerFilter = useCustomerFilter(values.mobile);
  const dateRangeInvalid = Boolean(values.from && values.to && values.from > values.to);
  const filtersInvalid = customerFilter.error || dateRangeInvalid;
  const [openPaymentId, setOpenPaymentId] = useState<string | null>(null);

  const { data, isLoading, isError, isFetching, refetch } = usePaymentsQuery(
    {
      status: (values.status || undefined) as PaymentStatus | undefined,
      userId: customerFilter.userId,
      from: values.from || undefined,
      to: values.to || undefined,
      sortBy: sort.key,
      sortDir: sort.direction,
      page,
      pageSize,
    },
    customerFilter.ready && !dateRangeInvalid,
  );
  const shown = !filtersInvalid && customerFilter.ready ? data : undefined;
  const payments = shown?.items ?? [];
  const pastTheEnd = useClampPage(shown, page, setPage);
  const customers = useCustomerNames(payments.map((p) => p.userId));

  return (
    <>
      <TransactionFilters
        mobile={values.mobile}
        from={values.from}
        to={values.to}
        customerFilter={customerFilter}
        dateRangeInvalid={dateRangeInvalid}
        onChange={setFilter}
        hasFilters={hasFilters}
        onClear={clearFilters}
      >
        <TextField
          select
          label="Status"
          size="small"
          value={values.status}
          onChange={(e) => setFilter('status', e.target.value)}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All</MenuItem>
          {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </TransactionFilters>

      <ListStates
        what="recharges"
        filtersInvalid={filtersInvalid}
        waiting={!customerFilter.ready || isLoading || (isFetching && !data)}
        isError={isError}
        onRetry={() => refetch()}
        empty={Boolean(shown) && !pastTheEnd && payments.length === 0}
        hasFilters={hasFilters}
      />

      {shown && !isError && payments.length > 0 && (
        <TableContainer component={Paper} sx={{ overflowX: 'auto', opacity: isFetching ? 0.6 : 1 }}>
          <Table aria-label="Recharge">
            <TableHead>
              <TableRow>
                <TableCell component="th" scope="col">Recharge ID</TableCell>
                <SortHeader label="Created" column="createdAt" sort={sort} onSort={onSort} firstDirection="desc" />
                <TableCell component="th" scope="col">Customer</TableCell>
                <SortHeader label="Method" column="method" sort={sort} onSort={onSort} />
                <SortHeader label="Amount" column="amountPaise" sort={sort} onSort={onSort} firstDirection="desc" align="right" />
                <SortHeader label="Status" column="status" sort={sort} onSort={onSort} />
              </TableRow>
            </TableHead>
            <TableBody>
              {payments.map((payment) => (
                <TableRow key={payment.paymentId} hover>
                  <TableCell>
                    <Link
                      component="button"
                      onClick={() => setOpenPaymentId(payment.paymentId)}
                      sx={{ fontFamily: 'monospace', textAlign: 'left' }}
                    >
                      {payment.paymentId}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDateTime(payment.createdAt)}</TableCell>
                  <TableCell>
                    <CustomerCell userId={payment.userId} customers={customers} />
                  </TableCell>
                  <TableCell>{payment.method ?? '—'}</TableCell>
                  <TableCell align="right">{formatPaise(payment.amountPaise)}</TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={payment.status} />
                  </TableCell>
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

      <PaymentDetailDialog paymentId={openPaymentId} onClose={() => setOpenPaymentId(null)} />
    </>
  );
}
