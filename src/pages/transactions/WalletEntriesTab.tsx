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
import Typography from '@mui/material/Typography';
import { LedgerType } from '../../api/types';
import CustomerCell from '../../components/CustomerCell';
import ListStates from '../../components/ListStates';
import { useCustomerFilter, useCustomerNames } from '../../hooks/useCustomerNames';
import { PAGE_SIZE_OPTIONS, useClampPage, useUrlFilters } from '../../hooks/useUrlFilters';
import { formatDateTime } from '../../utils/formatters';
import { formatPaise } from '../../utils/money';
import { LEDGER_TYPE_LABELS } from '../../utils/orderLabels';
import { useWalletTransactionsQuery } from './hooks';
import TransactionFilters from './TransactionFilters';

const FILTER_KEYS = ['mobile', 'type', 'from', 'to'] as const;

/** Every wallet ledger entry (recharges, order payments, refunds, …),
 * newest first. */
export default function WalletEntriesTab() {
  const { values, page, pageSize, setFilter, setPage, setPageSize, clearFilters, hasFilters } =
    useUrlFilters(FILTER_KEYS);
  const customerFilter = useCustomerFilter(values.mobile);
  const dateRangeInvalid = Boolean(values.from && values.to && values.from > values.to);
  const filtersInvalid = customerFilter.error || dateRangeInvalid;

  const { data, isLoading, isError, isFetching, refetch } = useWalletTransactionsQuery(
    {
      types: values.type ? [values.type as LedgerType] : undefined,
      userId: customerFilter.userId,
      from: values.from || undefined,
      to: values.to || undefined,
      page,
      pageSize,
    },
    customerFilter.ready && !dateRangeInvalid,
  );
  const shown = !filtersInvalid && customerFilter.ready ? data : undefined;
  const entries = shown?.items ?? [];
  const pastTheEnd = useClampPage(shown, page, setPage);
  const customers = useCustomerNames(entries.map((e) => e.userId));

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
          label="Type"
          size="small"
          value={values.type}
          onChange={(e) => setFilter('type', e.target.value)}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">All</MenuItem>
          {Object.entries(LEDGER_TYPE_LABELS).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </TransactionFilters>

      <ListStates
        what="wallet entries"
        filtersInvalid={filtersInvalid}
        waiting={!customerFilter.ready || isLoading || (isFetching && !data)}
        isError={isError}
        onRetry={() => refetch()}
        empty={Boolean(shown) && !pastTheEnd && entries.length === 0}
        hasFilters={hasFilters}
      />

      {shown && !isError && entries.length > 0 && (
        <TableContainer component={Paper} sx={{ overflowX: 'auto', opacity: isFetching ? 0.6 : 1 }}>
          <Table aria-label="Wallet entries">
            <TableHead>
              <TableRow>
                <TableCell component="th" scope="col">Date</TableCell>
                <TableCell component="th" scope="col">Customer</TableCell>
                <TableCell component="th" scope="col">Type</TableCell>
                <TableCell component="th" scope="col">Description</TableCell>
                <TableCell component="th" scope="col" align="right">Amount</TableCell>
                <TableCell component="th" scope="col" align="right">Balance After</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.id} hover>
                  <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                  <TableCell>
                    <CustomerCell userId={entry.userId} customers={customers} />
                  </TableCell>
                  <TableCell>{LEDGER_TYPE_LABELS[entry.type] ?? entry.type}</TableCell>
                  <TableCell>
                    {entry.description ?? '—'}
                    {entry.ref && (
                      <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>
                        {entry.ref}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: entry.amountPaise < 0 ? 'error.main' : entry.amountPaise > 0 ? 'success.main' : undefined }}
                  >
                    {formatPaise(entry.amountPaise, { signed: true })}
                  </TableCell>
                  <TableCell align="right">{formatPaise(entry.balanceAfterPaise)}</TableCell>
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
    </>
  );
}
