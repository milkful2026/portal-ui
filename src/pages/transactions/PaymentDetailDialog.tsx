import { ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import CustomerCell from '../../components/CustomerCell';
import { useCustomerNames } from '../../hooks/useCustomerNames';
import { formatDateTime } from '../../utils/formatters';
import { formatPaise } from '../../utils/money';
import { usePaymentQuery } from './hooks';
import PaymentStatusBadge from './PaymentStatusBadge';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 200 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Box sx={{ typography: 'body1', wordBreak: 'break-all' }}>{children}</Box>
    </Box>
  );
}

const PURPOSE_LABELS: Record<string, string> = { WALLET_RECHARGE: 'Wallet recharge' };

/** A payment, with the Razorpay references and when each update arrived
 * (the raw payloads aren't shown: they hold customer details). */
export default function PaymentDetailDialog({ paymentId, onClose }: { paymentId: string | null; onClose: () => void }) {
  const { data: payment, isLoading, isError, refetch } = usePaymentQuery(paymentId);
  const customers = useCustomerNames(payment ? [payment.userId] : []);

  return (
    <Dialog open={Boolean(paymentId)} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="payment-title">
      <DialogTitle id="payment-title">Recharge</DialogTitle>
      <DialogContent>
        {isLoading && (
          <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
            <CircularProgress size={20} />
            <Typography>Loading payment…</Typography>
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
        {payment && (
          <>
            <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap', mb: 3 }}>
              <Field label="Recharge ID">{payment.paymentId}</Field>
              <Field label="Status">
                <PaymentStatusBadge status={payment.status} />
              </Field>
              <Field label="Amount">{formatPaise(payment.amountPaise)}</Field>
              <Field label="Customer">
                <CustomerCell userId={payment.userId} customers={customers} />
              </Field>
              <Field label="Purpose">{PURPOSE_LABELS[payment.purpose] ?? payment.purpose}</Field>
              <Field label="Method">{payment.method ?? '—'}</Field>
              <Field label="Razorpay Order">{payment.razorpayOrderId ?? '—'}</Field>
              <Field label="Razorpay Payment">{payment.razorpayPaymentId ?? '—'}</Field>
              <Field label="Created">{formatDateTime(payment.createdAt)}</Field>
              <Field label="Captured">{formatDateTime(payment.capturedAt)}</Field>
              <Field label="Last Updated">{formatDateTime(payment.updatedAt)}</Field>
              {(payment.failureReason || payment.failureCode) && (
                <Field label="Failure">
                  {[payment.failureCode, payment.failureReason].filter(Boolean).join(': ')}
                </Field>
              )}
            </Stack>
            <Typography variant="h3" sx={{ mb: 1 }}>
              Updates received
            </Typography>
            {payment.events.length === 0 ? (
              <Typography color="text.secondary">None yet.</Typography>
            ) : (
              <Table size="small" aria-label="Updates received">
                <TableHead>
                  <TableRow>
                    <TableCell component="th" scope="col">Received</TableCell>
                    <TableCell component="th" scope="col">From</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {payment.events.map((event, i) => (
                    <TableRow key={i}>
                      <TableCell>{formatDateTime(event.receivedAt)}</TableCell>
                      <TableCell>{event.source}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
