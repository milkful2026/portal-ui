import { useEffect, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import { useSnackbar } from 'notistack';
import { ApiError, CustomerAccountType, CustomerStatus } from '../../api/types';
import { EMPTY_NEW_CUSTOMER, NewCustomerErrors, NewCustomerForm, validateNewCustomer } from '../../utils/newCustomer';
import { useCreateCustomerMutation } from './hooks';

const STATUSES: CustomerStatus[] = ['Active', 'Suspended', 'Deactivated'];
const ACCOUNT_TYPES: Array<{ value: CustomerAccountType; label: string }> = [
  { value: 'B2C', label: 'B2C (household)' },
  { value: 'B2B', label: 'B2B (business)' },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Add a customer from the portal. Creates the same account as signing up
 * in the app (they can then sign in with an OTP on this mobile number),
 * with their delivery address and a starting status.
 */
export default function AddCustomerDialog({ open, onClose }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useCreateCustomerMutation();
  const [form, setForm] = useState<NewCustomerForm>(EMPTY_NEW_CUSTOMER);
  const [errors, setErrors] = useState<NewCustomerErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const submitting = mutation.isPending;

  useEffect(() => {
    if (open) {
      setForm(EMPTY_NEW_CUSTOMER);
      setErrors({});
      setFormError(null);
    }
  }, [open]);

  function set<K extends keyof NewCustomerForm>(field: K, value: NewCustomerForm[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function field(
    name: keyof NewCustomerForm,
    label: string,
    { helperText, ...extra }: { helperText?: string } & Record<string, unknown> = {},
  ) {
    return (
      <TextField
        label={label}
        fullWidth
        value={form[name]}
        onChange={(e) => set(name, e.target.value as never)}
        disabled={submitting}
        {...extra}
        error={Boolean(errors[name])}
        helperText={errors[name] ?? helperText ?? ' '}
      />
    );
  }

  async function handleSave() {
    const { errors: found, request } = validateNewCustomer(form);
    setErrors(found);
    if (!request) return;
    setFormError(null);
    try {
      const created = await mutation.mutateAsync(request);
      enqueueSnackbar(`${created.name} added.`, { variant: 'success' });
      onClose();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    }
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add customer</DialogTitle>
      <DialogContent>
        <Stack spacing={1} sx={{ mt: 1 }}>
          {formError && (
            <Alert severity="error" sx={{ mb: 1 }}>
              {formError}
            </Alert>
          )}
          {field('name', 'Name', { required: true, autoFocus: true })}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              {field('mobile', 'Mobile', {
                required: true,
                helperText: 'They sign in to the app with this number',
                slotProps: {
                  input: { startAdornment: <InputAdornment position="start">+91</InputAdornment> },
                  htmlInput: { inputMode: 'numeric' },
                },
              })}
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>{field('email', 'Email', { type: 'email', helperText: 'Optional' })}</Grid>
          </Grid>

          <TextField
            select
            label="Account Type"
            fullWidth
            value={form.accountType}
            onChange={(e) => set('accountType', e.target.value as CustomerAccountType)}
            helperText=" "
            disabled={submitting}
          >
            {ACCOUNT_TYPES.map((t) => (
              <MenuItem key={t.value} value={t.value}>
                {t.label}
              </MenuItem>
            ))}
          </TextField>

          <Typography variant="subtitle2" sx={{ pt: 1 }}>
            Address
          </Typography>
          {field('line1', 'House / flat / street', { required: true })}
          {field('line2', 'Area / locality', { helperText: 'Optional' })}
          {field('landmark', 'Landmark', { helperText: 'Optional' })}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>{field('city', 'City', { required: true })}</Grid>
            <Grid size={{ xs: 12, sm: 4 }}>{field('state', 'State', { required: true })}</Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              {field('pincode', 'Pincode', { required: true, slotProps: { htmlInput: { inputMode: 'numeric' } } })}
            </Grid>
          </Grid>
          {field('location', 'Map location', {
            required: true,
            placeholder: '18.5590, 73.7868',
            helperText: 'Right-click the address in Google Maps and click the coordinates to copy them',
          })}

          <Typography variant="subtitle2" sx={{ pt: 1 }}>
            Status
          </Typography>
          <TextField
            select
            label="Status"
            fullWidth
            value={form.status}
            onChange={(e) => set('status', e.target.value as CustomerStatus)}
            helperText={
              form.status === 'Active' ? ' ' : 'They will not be able to sign in to the app until reactivated'
            }
            disabled={submitting}
          >
            {STATUSES.map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </TextField>
          {form.status !== 'Active' && field('reason', 'Reason', { required: true, multiline: true, minRows: 2 })}
          {form.status === 'Suspended' &&
            field('until', 'Suspended until', {
              required: true,
              type: 'date',
              slotProps: { inputLabel: { shrink: true } },
            })}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={handleSave} variant="contained" disabled={submitting}>
          {submitting ? 'Adding…' : 'Add customer'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
