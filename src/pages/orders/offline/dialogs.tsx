import { ReactNode, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import { useSnackbar } from 'notistack';
import { AdminOrder, ApiError, MarkPaidRequest } from '../../../api/types';
import {
  istToday,
  PAYMENT_METHOD_LABELS,
  REASON_MAX,
  REFERENCE_MAX,
  referenceRequired,
  validateReason,
  validateReference,
} from '../../../utils/offlineSale';
import { useCancelOfflineSale, useMarkPaid, useMarkUnpaid } from './hooks';

const CONFLICT = 'This sale was changed by someone else. Close this and check the latest version.';

/** The message for a failed correction, in plain words. */
function errorMessage(error: unknown): string | null {
  if (!error) return null;
  if (!(error instanceof ApiError) || error.httpStatus === 0 || error.httpStatus >= 500) {
    return "Couldn't reach a service. Nothing was saved; try again.";
  }
  switch (error.code) {
    case 'REVISION_CONFLICT':
      return CONFLICT;
    case 'ORDER_CANCELLED':
      return 'This sale has been cancelled.';
    case 'ALREADY_PAID':
      return 'This sale is already marked paid.';
    case 'NOT_SETTLED_CREDIT':
      return 'Only a Credit sale that was marked paid can be marked unpaid.';
    case 'INSUFFICIENT_STOCK':
      return 'Not enough stock to make this change. Correct stock in Inventory first.';
    default:
      return error.message;
  }
}

interface ReasonDialogProps {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  dismissLabel: string;
  pending: boolean;
  error: unknown;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

/** A confirm dialog with a required reason (3-500 characters). */
function ReasonDialog(props: ReasonDialogProps) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const titleId = `${props.confirmLabel.replace(/\s+/g, '-').toLowerCase()}-title`;
  const message = errorMessage(props.error);

  function close() {
    if (props.pending) return;
    setReason('');
    setReasonError(null);
    props.onClose();
  }

  function confirm() {
    const problem = validateReason(reason);
    setReasonError(problem);
    if (!problem) props.onConfirm(reason.trim());
  }

  return (
    <Dialog open={props.open} onClose={close} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{props.title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{props.body}</DialogContentText>
        {message && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {message}
          </Alert>
        )}
        <TextField
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={Boolean(reasonError)}
          helperText={reasonError ?? `Kept in the sale's history. Up to ${REASON_MAX} characters.`}
          multiline
          minRows={2}
          fullWidth
          required
          autoFocus
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={props.pending}>
          {props.dismissLabel}
        </Button>
        <Button variant="contained" color="error" onClick={confirm} disabled={props.pending}>
          {props.pending ? props.busyLabel : props.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

interface OrderDialogProps {
  order: AdminOrder;
  open: boolean;
  onClose: () => void;
}

/** SuperAdmin: cancel an offline sale. Stock for every line is returned. */
export function CancelOfflineSaleDialog({ order, open, onClose }: OrderDialogProps) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useCancelOfflineSale(order.orderId);
  return (
    <ReasonDialog
      open={open}
      title="Cancel offline sale?"
      body="Stock for every line will be returned, and the sale can't be edited afterwards."
      confirmLabel="Cancel sale"
      busyLabel="Cancelling…"
      dismissLabel="Keep sale"
      pending={mutation.isPending}
      error={mutation.error}
      onConfirm={(reason) =>
        mutation.mutate(
          { expectedRevision: order.offline!.revision, reason },
          {
            onSuccess: () => {
              enqueueSnackbar('Sale cancelled. Stock returned.', { variant: 'success' });
              mutation.reset();
              onClose();
            },
          },
        )
      }
      onClose={() => {
        mutation.reset();
        onClose();
      }}
    />
  );
}

/** SuperAdmin: undo a mark-paid on a Credit sale. */
export function MarkUnpaidDialog({ order, open, onClose }: OrderDialogProps) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useMarkUnpaid(order.orderId);
  return (
    <ReasonDialog
      open={open}
      title="Mark sale as unpaid?"
      body="The recorded payment is cleared and the sale is listed as Unpaid again."
      confirmLabel="Mark as unpaid"
      busyLabel="Saving…"
      dismissLabel="Cancel"
      pending={mutation.isPending}
      error={mutation.error}
      onConfirm={(reason) =>
        mutation.mutate(
          { expectedRevision: order.offline!.revision, reason },
          {
            onSuccess: () => {
              enqueueSnackbar('Sale marked unpaid', { variant: 'success' });
              mutation.reset();
              onClose();
            },
          },
        )
      }
      onClose={() => {
        mutation.reset();
        onClose();
      }}
    />
  );
}

type ReceivedVia = MarkPaidRequest['receivedVia'];
const RECEIVED_VIA: ReceivedVia[] = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'];

/** Any Orders-page admin: record that a Credit sale has been paid (D14). */
export function MarkPaidDialog({ order, open, onClose }: OrderDialogProps) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useMarkPaid(order.orderId);
  const [via, setVia] = useState<ReceivedVia | ''>('');
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(istToday());
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const today = istToday();
  const message = errorMessage(mutation.error);

  function reset() {
    setVia('');
    setReference('');
    setPaidOn(istToday());
    setErrors({});
    mutation.reset();
  }

  function close() {
    if (mutation.isPending) return;
    reset();
    onClose();
  }

  function confirm() {
    const next = {
      via: via ? null : 'Choose how the payment was received',
      reference: validateReference(via, reference),
      paidOn:
        !paidOn || paidOn < order.deliveryDate || paidOn > today
          ? 'The payment date must be between the sale date and today'
          : null,
    };
    setErrors(next);
    if (next.via || next.reference || next.paidOn) return;
    mutation.mutate(
      {
        expectedRevision: order.offline!.revision,
        receivedVia: via as ReceivedVia,
        paymentReference: reference.trim() || null,
        paidOn,
      },
      {
        onSuccess: () => {
          enqueueSnackbar('Payment recorded', { variant: 'success' });
          reset();
          onClose();
        },
      },
    );
  }

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" aria-labelledby="mark-paid-title">
      <DialogTitle id="mark-paid-title">Mark sale as paid</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          Record how the customer paid for this credit sale. It stays listed as a Credit sale.
        </DialogContentText>
        {message && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {message}
          </Alert>
        )}
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            select
            label="Received via"
            required
            value={via}
            onChange={(e) => setVia(e.target.value as ReceivedVia)}
            error={Boolean(errors.via)}
            helperText={errors.via}
          >
            {RECEIVED_VIA.map((m) => (
              <MenuItem key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Payment reference no."
            required={referenceRequired(via)}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            error={Boolean(errors.reference)}
            helperText={errors.reference}
            slotProps={{ htmlInput: { maxLength: REFERENCE_MAX } }}
          />
          <TextField
            label="Paid on"
            type="date"
            required
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
            error={Boolean(errors.paidOn)}
            helperText={errors.paidOn}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: order.deliveryDate, max: today } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button variant="contained" onClick={confirm} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Mark as paid'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
