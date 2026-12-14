import { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import { useSnackbar } from 'notistack';
import { AdminOrder, ApiError } from '../../api/types';
import { formatPaise } from '../../utils/money';
import { formatDate } from '../../utils/formatters';
import { CANCEL_REASON_MAX, validateCancelReason } from '../../utils/orderLabels';
import { useCancelOrderMutation } from './hooks';

interface Props {
  order: AdminOrder;
  open: boolean;
  onClose: () => void;
}

/** Cancel order: a reason is required and is kept on the order. The
 * order service refunds what was charged to the customer's wallet. */
export default function CancelOrderDialog({ order, open, onClose }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useCancelOrderMutation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  function close() {
    if (mutation.isPending) return;
    setReason('');
    setReasonError(null);
    mutation.reset();
    onClose();
  }

  function submit() {
    const error = validateCancelReason(reason);
    setReasonError(error);
    if (error) return;
    mutation.mutate(
      { orderId: order.orderId, reason: reason.trim() },
      {
        onSuccess: () => {
          enqueueSnackbar('Order cancelled.', { variant: 'success' });
          setReason('');
          mutation.reset();
          onClose();
        },
      },
    );
  }

  const serverError = mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'Something went wrong. Try again.' : null;

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" aria-labelledby="cancel-order-title">
      <DialogTitle id="cancel-order-title">Cancel order</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          The {formatPaise(order.amountPaise)} order for delivery on {formatDate(order.deliveryDate)} will not be
          delivered. Anything charged for it is refunded to the customer&apos;s wallet.
        </DialogContentText>
        {serverError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {serverError}
          </Alert>
        )}
        <TextField
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={Boolean(reasonError)}
          helperText={reasonError ?? `Kept on the order. Up to ${CANCEL_REASON_MAX} characters.`}
          multiline
          minRows={2}
          fullWidth
          required
          autoFocus
          slotProps={{ htmlInput: { maxLength: CANCEL_REASON_MAX + 50 } }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={mutation.isPending}>
          Keep order
        </Button>
        <Button variant="contained" color="error" onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending ? 'Cancelling…' : 'Cancel order'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
