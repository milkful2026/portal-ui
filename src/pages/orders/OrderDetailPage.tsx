import { ReactNode, useState } from 'react';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { ApiError } from '../../api/types';
import { useOrderQuery, useProductNames } from './hooks';
import OrderStatusBadge from './OrderStatusBadge';
import CancelOrderDialog from './CancelOrderDialog';
import OfflineSaleSection from './offline/OfflineSaleSection';
import { CancelOfflineSaleDialog, MarkPaidDialog, MarkUnpaidDialog } from './offline/dialogs';
import { useIsSuperAdmin } from '../../hooks/useIsSuperAdmin';
import CustomerCell from '../../components/CustomerCell';
import { useCustomerNames } from '../../hooks/useCustomerNames';
import { useAdminNames } from '../../hooks/useAdminNames';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { formatPaise } from '../../utils/money';
import {
  cancellationSummary,
  failureReasonLabel,
  ORDER_SOURCE_LABELS,
  REFUND_STATE_LABELS,
} from '../../utils/orderLabels';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 180 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Box sx={{ typography: 'body1' }}>{children}</Box>
    </Box>
  );
}

/** One order: who it's for, what's in it, and its payment/cancellation
 * state. A confirmed order whose delivery day hasn't passed can be
 * cancelled from here. */
export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  // Back returns to the list as it was filtered (OrdersListPage passes its
  // query string along).
  const listSearch = (useLocation().state as { listSearch?: string } | null)?.listSearch ?? '';
  const { data: order, isLoading, isError, error, refetch } = useOrderQuery(orderId);
  const customers = useCustomerNames(order ? [order.userId] : []);
  const productName = useProductNames(order?.items.map((i) => i.productId) ?? []);
  const adminName = useAdminNames(order?.cancelledByAdminId ? [order.cancelledByAdminId] : []);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [offlineDialog, setOfflineDialog] = useState<'cancel' | 'paid' | 'unpaid' | null>(null);
  const isSuperAdmin = useIsSuperAdmin();
  const offline = order?.offline;
  const open = order?.status !== 'CANCELLED';

  const notFound = error instanceof ApiError && error.httpStatus === 404;

  return (
    <Box>
      <Button component={RouterLink} to={`/orders${listSearch}`} startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
        Back to Orders
      </Button>

      {isLoading && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading order…</Typography>
        </Box>
      )}

      {isError && notFound && <Alert severity="info">Order not found.</Alert>}

      {isError && !notFound && (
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

      {order && (
        <>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}
          >
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="h1" component="h1" sx={{ wordBreak: 'break-all' }}>
                Order {order.orderId}
              </Typography>
              <OrderStatusBadge status={order.status} />
            </Stack>
            {order.adminCanCancel && !offline && (
              <Button variant="outlined" color="error" onClick={() => setCancelOpen(true)}>
                Cancel order
              </Button>
            )}
            {offline && open && (
              <Stack direction="row" spacing={1}>
                {offline.paymentStatus === 'UNPAID' && (
                  <Button variant="contained" onClick={() => setOfflineDialog('paid')}>
                    Mark as paid
                  </Button>
                )}
                {isSuperAdmin && offline.paymentStatus === 'PAID' && offline.paymentMethod === 'CREDIT' && (
                  <Button variant="outlined" onClick={() => setOfflineDialog('unpaid')}>
                    Mark as unpaid
                  </Button>
                )}
                {isSuperAdmin && (
                  <>
                    <Button variant="outlined" component={RouterLink} to={`/orders/${order.orderId}/offline/edit`}>
                      Edit
                    </Button>
                    <Button variant="outlined" color="error" onClick={() => setOfflineDialog('cancel')}>
                      Cancel sale
                    </Button>
                  </>
                )}
              </Stack>
            )}
          </Stack>

          <Card variant="outlined" sx={{ mb: 3 }}>
            <CardContent>
              <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Field label="Customer">
                  <CustomerCell userId={order.userId} customers={customers} />
                </Field>
                <Field label="Type">{ORDER_SOURCE_LABELS[order.source]}</Field>
                <Field label={offline ? 'Sale date' : 'Delivery Date'}>{formatDate(order.deliveryDate)}</Field>
                <Field label={offline ? 'Total before GST' : 'Amount'}>{formatPaise(order.amountPaise)}</Field>
                <Field label="Placed">{formatDateTime(order.createdAt)}</Field>
                <Field label="Confirmed">{formatDateTime(order.confirmedAt)}</Field>
                {order.subscriptionId && <Field label="Subscription">{order.subscriptionId}</Field>}
                {order.checkoutId && <Field label="Checkout">{order.checkoutId}</Field>}
                {order.cancellableUntil && (
                  <Field label="Customer can cancel until">{formatDateTime(order.cancellableUntil)}</Field>
                )}
                {order.failureReason && order.status !== 'CANCELLED' && (
                  <Field label="Failure Reason">{failureReasonLabel(order.failureReason)}</Field>
                )}
              </Stack>
            </CardContent>
          </Card>

          {order.status === 'CANCELLED' && (
            <>
              <Typography variant="h3" sx={{ mb: 2 }}>
                Cancellation
              </Typography>
              <Card variant="outlined" sx={{ mb: 3 }}>
                <CardContent>
                  <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
                    <Field label="Cancelled By">
                      {order.cancelledBy === 'ADMIN'
                        ? order.cancelledByAdminId
                          ? adminName(order.cancelledByAdminId)
                          : 'An admin'
                        : order.cancelledBy === 'CUSTOMER'
                          ? 'Customer'
                          : 'System'}
                    </Field>
                    <Field label="Cancelled At">{formatDateTime(order.cancelledAt)}</Field>
                    <Field label="Reason">
                      {cancellationSummary(order) ?? failureReasonLabel(order.failureReason) ?? '—'}
                    </Field>
                    {!offline && (
                      <Field label="Refund">
                        {order.refundState ? REFUND_STATE_LABELS[order.refundState] : '—'}
                        {order.refundedAt && (
                          <Typography variant="body2" color="text.secondary">
                            {formatDateTime(order.refundedAt)}
                          </Typography>
                        )}
                      </Field>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            </>
          )}

          {offline && <OfflineSaleSection offline={offline} productName={productName} />}

          {!offline && (
          <>
          <Typography variant="h3" sx={{ mb: 2 }}>
            Items
          </Typography>
          <TableContainer component={Paper} sx={{ mb: 3 }}>
            <Table aria-label="Items">
              <TableHead>
                <TableRow>
                  <TableCell component="th" scope="col">Product</TableCell>
                  <TableCell component="th" scope="col" align="right">Quantity</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {order.items.map((item) => (
                  <TableRow key={item.productId}>
                    <TableCell>{productName(item.productId)}</TableCell>
                    <TableCell align="right">{item.quantity}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          </>
          )}

          <CancelOrderDialog order={order} open={cancelOpen} onClose={() => setCancelOpen(false)} />
          {offline && (
            <>
              <CancelOfflineSaleDialog
                order={order}
                open={offlineDialog === 'cancel'}
                onClose={() => setOfflineDialog(null)}
              />
              <MarkPaidDialog order={order} open={offlineDialog === 'paid'} onClose={() => setOfflineDialog(null)} />
              <MarkUnpaidDialog order={order} open={offlineDialog === 'unpaid'} onClose={() => setOfflineDialog(null)} />
            </>
          )}
        </>
      )}
    </Box>
  );
}
