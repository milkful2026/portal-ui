import { useMemo, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import Paper from '@mui/material/Paper';
import TablePagination from '@mui/material/TablePagination';
import TableSortLabel from '@mui/material/TableSortLabel';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AdjustStockDialog from './AdjustStockDialog';
import ReceiveStockDialog from './ReceiveStockDialog';
import { useInventoryAuditLogQuery, useInventoryDetailQuery, useProductBatchesQuery } from './hooks';
import InventoryStockStateBadge from './InventoryStockStateBadge';
import SellingSwitch from './SellingSwitch';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { nextSort, SortDirection, SortState, sortRows, timeValue } from '../../utils/tableSort';
import { InventoryAuditLogEntry, StockBatch } from '../../api/types';
import { useAdminNames } from '../../hooks/useAdminNames';

type BatchSortKey = 'quantity' | 'expiryDate' | 'receivedAt';
type AuditSortKey =
  | 'action'
  | 'previousOnHand'
  | 'newOnHand'
  | 'quantityDelta'
  | 'reason'
  | 'modifiedBy'
  | 'createdAt';

/** Default order: newest first in both tables. */
const DEFAULT_BATCH_SORT: SortState<BatchSortKey> = { key: 'receivedAt', direction: 'desc' };
const DEFAULT_AUDIT_SORT: SortState<AuditSortKey> = { key: 'createdAt', direction: 'desc' };

function actionLabel(entry: InventoryAuditLogEntry): string {
  return entry.actionType === 'ADJUST' ? 'Adjust' : 'Receive';
}

function batchValue(batch: StockBatch, key: BatchSortKey) {
  switch (key) {
    case 'quantity':
      return batch.quantity;
    case 'expiryDate':
      return timeValue(batch.expiryDate);
    default:
      return timeValue(batch.receivedAt);
  }
}

function auditValue(entry: InventoryAuditLogEntry, key: AuditSortKey, nameOf: (id: string) => string) {
  switch (key) {
    case 'action':
      return actionLabel(entry);
    case 'modifiedBy':
      return nameOf(entry.actorAdminId);
    case 'createdAt':
      return timeValue(entry.createdAt);
    default:
      return entry[key];
  }
}

/** A column header that sorts its table when clicked. Dates start newest
 * first; other columns start ascending. */
function SortHeader<K extends string>({
  label,
  column,
  sort,
  onSort,
  firstDirection = 'asc',
}: {
  label: string;
  column: K;
  sort: SortState<K>;
  onSort: (next: SortState<K>) => void;
  firstDirection?: SortDirection;
}) {
  const active = sort.key === column;
  return (
    <TableCell component="th" scope="col" sortDirection={active ? sort.direction : false}>
      <TableSortLabel
        active={active}
        direction={active ? sort.direction : firstDirection}
        onClick={() => onSort(nextSort(sort, column, firstDirection))}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );
}

/** Rows per page for the Batches and Audit Trail tables. */
const ROWS_PER_PAGE = 10;

/** The rows on `page`, with the page clamped to the last one that exists
 * (the list can shrink, e.g. after a refetch). */
function pageOf<T>(rows: T[], page: number): { page: number; rows: T[]; offset: number } {
  const lastPage = Math.max(0, Math.ceil(rows.length / ROWS_PER_PAGE) - 1);
  const current = Math.min(page, lastPage);
  const offset = current * ROWS_PER_PAGE;
  return { page: current, rows: rows.slice(offset, offset + ROWS_PER_PAGE), offset };
}

/**
 * Product detail view (FR-3): aggregate on-hand/reserved/available/
 * stockState + a batch/expiry table (oldest-expiry-first, matching MA-150
 * FR-2's own FIFO draw order) + an audit-trail table below it (newest-
 * first), reusing the exact table shape CustomerDetailPage's status-
 * history table already established. A dedicated route
 * (`/inventory/{productId}`), not a drawer, per spec section 6 citing
 * CustomerDetailPage's own precedent explicitly - not re-litigated here.
 */
export default function InventoryDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const { data: item, isLoading, isError, refetch } = useInventoryDetailQuery(productId);
  const {
    data: batches,
    isLoading: batchesLoading,
    isError: batchesError,
    refetch: refetchBatches,
  } = useProductBatchesQuery(productId);
  const {
    data: auditLogResult,
    isLoading: auditLoading,
    isError: auditError,
    refetch: refetchAuditLog,
  } = useInventoryAuditLogQuery(productId);
  const auditLog = auditLogResult?.items;

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [batchesPage, setBatchesPage] = useState(0);
  const [auditPage, setAuditPage] = useState(0);
  const [batchSort, setBatchSort] = useState(DEFAULT_BATCH_SORT);
  const [auditSort, setAuditSort] = useState(DEFAULT_AUDIT_SORT);
  // Sort every loaded row, then page: sorting is across the whole list,
  // not just the page on screen.
  const sortedBatches = useMemo(() => sortRows(batches ?? [], batchSort, batchValue), [batches, batchSort]);
  // "Modified By" shows the admin's name, not their id.
  const adminName = useAdminNames((auditLog ?? []).map((e) => e.actorAdminId));
  const sortedAudit = useMemo(
    () => sortRows(auditLog ?? [], auditSort, (entry, key) => auditValue(entry, key, adminName)),
    [auditLog, auditSort, adminName],
  );
  const batchesView = pageOf(sortedBatches, batchesPage);
  const auditView = pageOf(sortedAudit, auditPage);
  // A new sort starts again at the first page.
  const sortBatches = (next: SortState<BatchSortKey>) => {
    setBatchSort(next);
    setBatchesPage(0);
  };
  const sortAudit = (next: SortState<AuditSortKey>) => {
    setAuditSort(next);
    setAuditPage(0);
  };

  return (
    <Box>
      <Button component={RouterLink} to="/inventory" startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
        Back to Inventory
      </Button>

      {isLoading && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading product...</Typography>
        </Box>
      )}

      {isError && (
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

      {!isLoading && !isError && !item && <Alert severity="info">Product not found.</Alert>}

      {!isLoading && !isError && item && (
        <>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
            <Typography variant="h1" component="h1">
              {item.productId}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <SellingSwitch item={item} showLabel />
              <InventoryStockStateBadge state={item.stockState} />
              <Button variant="outlined" size="small" onClick={() => setAdjustOpen(true)}>
                Adjust
              </Button>
              <Button variant="contained" size="small" onClick={() => setReceiveOpen(true)}>
                Receive Stock
              </Button>
            </Stack>
          </Stack>

          {item.sellingEnabled === false && (
            <Alert severity="warning" sx={{ mb: 3 }}>
              Selling is off. Customers see this product as out of stock and can't order it. Turn Selling back on
              to make it available again.
            </Alert>
          )}

          <Card variant="outlined" sx={{ mb: 3 }}>
            <CardContent>
              <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Box sx={{ minWidth: 120 }}>
                  <Typography variant="body2" color="text.secondary">
                    On Hand
                  </Typography>
                  <Typography variant="h5">{item.onHand}</Typography>
                </Box>
                <Box sx={{ minWidth: 120 }}>
                  <Typography variant="body2" color="text.secondary">
                    Reserved
                  </Typography>
                  <Typography variant="h5">{item.reserved}</Typography>
                </Box>
                <Box sx={{ minWidth: 120 }}>
                  <Typography variant="body2" color="text.secondary">
                    Available
                  </Typography>
                  <Typography variant="h5">{item.available}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>

          <Typography variant="h3" sx={{ mb: 2 }}>
            Batches
          </Typography>

          {batchesLoading && (
            <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress size={20} />
              <Typography variant="body2">Loading batches...</Typography>
            </Box>
          )}

          {batchesError && (
            <Alert
              severity="error"
              sx={{ mb: 3 }}
              action={
                <Button color="inherit" size="small" onClick={() => refetchBatches()}>
                  Retry
                </Button>
              }
            >
              Couldn't load batches. Try again.
            </Alert>
          )}

          {!batchesLoading && !batchesError && batches && batches.length === 0 && (
            <Alert severity="info" sx={{ mb: 3 }}>
              No batches recorded yet.
            </Alert>
          )}

          {!batchesLoading && !batchesError && batches && batches.length > 0 && (
            <TableContainer component={Paper} sx={{ overflowX: 'auto', mb: 4 }}>
              <Table role="table" aria-label="Batches">
                <TableHead>
                  <TableRow>
                    <SortHeader label="Quantity" column="quantity" sort={batchSort} onSort={sortBatches} />
                    <SortHeader label="Expiry Date" column="expiryDate" sort={batchSort} onSort={sortBatches} />
                    <SortHeader
                      label="Received Date"
                      column="receivedAt"
                      sort={batchSort}
                      onSort={sortBatches}
                      firstDirection="desc"
                    />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {batchesView.rows.map((batch) => (
                    <TableRow key={batch.batchId}>
                      <TableCell>{batch.quantity}</TableCell>
                      <TableCell>{formatDate(batch.expiryDate)}</TableCell>
                      <TableCell>{formatDateTime(batch.receivedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                count={batches.length}
                page={batchesView.page}
                rowsPerPage={ROWS_PER_PAGE}
                rowsPerPageOptions={[]}
                onPageChange={(_, next) => setBatchesPage(next)}
                aria-label="Batches pages"
              />
            </TableContainer>
          )}

          <Typography variant="h3" sx={{ mb: 2 }}>
            Audit Trail
          </Typography>

          {auditLoading && (
            <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress size={20} />
              <Typography variant="body2">Loading audit trail...</Typography>
            </Box>
          )}

          {auditError && (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => refetchAuditLog()}>
                  Retry
                </Button>
              }
            >
              Couldn't load the audit trail. Try again.
            </Alert>
          )}

          {!auditLoading && !auditError && auditLog && auditLog.length === 0 && (
            <Alert severity="info">No adjustments or receipts recorded yet.</Alert>
          )}

          {!auditLoading && !auditError && auditLog && auditLog.length > 0 && (
            <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
              <Table role="table" aria-label="Audit Trail">
                <TableHead>
                  <TableRow>
                    <SortHeader label="Action" column="action" sort={auditSort} onSort={sortAudit} />
                    <SortHeader label="Previous On Hand" column="previousOnHand" sort={auditSort} onSort={sortAudit} />
                    <SortHeader label="New On Hand" column="newOnHand" sort={auditSort} onSort={sortAudit} />
                    <SortHeader label="Change" column="quantityDelta" sort={auditSort} onSort={sortAudit} />
                    <SortHeader label="Reason" column="reason" sort={auditSort} onSort={sortAudit} />
                    <SortHeader label="Modified By" column="modifiedBy" sort={auditSort} onSort={sortAudit} />
                    <SortHeader
                      label="Timestamp"
                      column="createdAt"
                      sort={auditSort}
                      onSort={sortAudit}
                      firstDirection="desc"
                    />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auditView.rows.map((entry, idx) => (
                    // No stable id on an audit entry (same constraint
                    // CustomerDetailPage's status-history table notes) -
                    // createdAt + index is safe since this list is
                    // read-only and never reordered by the user.
                    <TableRow key={`${entry.createdAt}-${auditView.offset + idx}`}>
                      <TableCell>{actionLabel(entry)}</TableCell>
                      <TableCell>{entry.previousOnHand}</TableCell>
                      <TableCell>{entry.newOnHand}</TableCell>
                      <TableCell>{entry.quantityDelta > 0 ? `+${entry.quantityDelta}` : entry.quantityDelta}</TableCell>
                      <TableCell>{entry.reason ?? '—'}</TableCell>
                      <TableCell>{adminName(entry.actorAdminId)}</TableCell>
                      <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination
                component="div"
                count={auditLog.length}
                page={auditView.page}
                rowsPerPage={ROWS_PER_PAGE}
                rowsPerPageOptions={[]}
                onPageChange={(_, next) => setAuditPage(next)}
                aria-label="Audit Trail pages"
              />
            </TableContainer>
          )}

          {!auditLoading &&
            !auditError &&
            auditLog &&
            auditLogResult &&
            auditLogResult.total > auditLog.length && (
              // getAuditLog() requests pageSize=500 (its own docstring),
              // not true pagination - this is the rare product whose
              // history exceeds even that, surfaced rather than silently
              // shown as if it were the complete trail.
              <Alert severity="info" sx={{ mt: 1 }}>
                Showing the most recent {auditLog.length} of {auditLogResult.total} entries.
              </Alert>
            )}
        </>
      )}

      <AdjustStockDialog open={adjustOpen} productId={productId ?? null} onClose={() => setAdjustOpen(false)} />
      <ReceiveStockDialog open={receiveOpen} productId={productId ?? null} onClose={() => setReceiveOpen(false)} />
    </Box>
  );
}