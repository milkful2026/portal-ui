import { useState } from 'react';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import { useSnackbar } from 'notistack';
import { ApiError, InventoryItem } from '../../api/types';
import { useSetSellingMutation } from './hooks';

interface Props {
  item: InventoryItem;
  /** Show "Selling: On/Off" next to the switch (detail page / cards). */
  showLabel?: boolean;
}

/** Per-product selling on/off. Off makes the product show as out of stock
 * everywhere (portal, mobile app, checkout) exactly as if its stock were
 * zero, while On Hand and Reserved stay as they are. Turning it off asks
 * for confirmation (and an optional reason for the audit trail); turning
 * it back on is immediate. */
export default function SellingSwitch({ item, showLabel = false }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useSetSellingMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState('');
  const enabled = item.sellingEnabled !== false;

  async function apply(nextEnabled: boolean, reasonText?: string) {
    try {
      await mutation.mutateAsync({ productId: item.productId, enabled: nextEnabled, reason: reasonText || undefined });
      enqueueSnackbar(
        nextEnabled
          ? `Selling turned on for ${item.productId}.`
          : `Selling turned off for ${item.productId}. Customers now see it as out of stock.`,
        { variant: 'success' },
      );
      setConfirmOpen(false);
      setReason('');
    } catch (err) {
      enqueueSnackbar(err instanceof ApiError ? err.message : 'Something went wrong. Try again.', { variant: 'error' });
    }
  }

  const toggle = (
    <Switch
      checked={enabled}
      disabled={mutation.isPending}
      onChange={(e) => (e.target.checked ? void apply(true) : setConfirmOpen(true))}
      slotProps={{ input: { 'aria-label': `Selling for ${item.productId}` } }}
      color="success"
    />
  );

  return (
    <>
      {showLabel ? (
        <FormControlLabel control={toggle} label={`Selling: ${enabled ? 'On' : 'Off'}`} />
      ) : (
        toggle
      )}

      <Dialog open={confirmOpen} onClose={mutation.isPending ? undefined : () => setConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Turn off selling?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Customers will see {item.productId} as out of stock and can't order it, just as if its stock were zero.
            On Hand and Reserved stay as they are, and existing orders aren't affected.
          </DialogContentText>
          <TextField
            label="Reason (optional)"
            fullWidth
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={() => void apply(false, reason.trim())} disabled={mutation.isPending}>
            Turn off
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
