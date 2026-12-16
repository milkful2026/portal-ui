import { useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useSnackbar } from 'notistack';
import OfflineSaleForm from './OfflineSaleForm';
import { emptySale, SaleFormValues } from './formState';
import { isUnavailable } from '../../../utils/offlineSale';
import { useRecordOfflineSale } from './hooks';

/** Record offline sale (MA-166 FR-1 to FR-4): a sale to a B2B customer made
 * outside the app. One Idempotency-Key per form open, so a double click or
 * a resend records the sale once. */
export default function RecordOfflineSalePage() {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const mutation = useRecordOfflineSale();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const initial = useMemo(() => emptySale(), []);
  // A double click fires both clicks before the button disables; send once.
  const sending = useRef(false);

  function submit(values: SaleFormValues) {
    if (sending.current) return;
    sending.current = true;
    const { reason, ...payload } = values;
    void reason;
    mutation.mutate(
      { payload, key: idempotencyKey },
      {
        onSettled: () => {
          sending.current = false;
        },
        onSuccess: (order) => {
          enqueueSnackbar('Offline sale recorded', { variant: 'success' });
          navigate(`/orders/${order.orderId}`);
        },
        onError: (error) => {
          if (isUnavailable(error)) {
            enqueueSnackbar("Couldn't reach a service. Nothing was saved; try again.", { variant: 'error' });
          }
        },
      },
    );
  }

  return (
    <Box>
      <Button component={RouterLink} to="/orders" startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
        Back to Orders
      </Button>
      <Typography variant="h1" component="h1" sx={{ mb: 1 }}>
        Record offline sale
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        A sale to a B2B customer made outside the app. Stock is reduced when you record it.
      </Typography>
      <OfflineSaleForm
        mode="record"
        initial={initial}
        submitting={mutation.isPending}
        serverError={mutation.error}
        onSubmit={submit}
        onCancel={() => navigate('/orders')}
      />
    </Box>
  );
}
