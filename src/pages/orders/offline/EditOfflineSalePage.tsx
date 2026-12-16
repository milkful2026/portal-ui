import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useSnackbar } from 'notistack';
import { AdminOrder, ApiError } from '../../../api/types';
import CustomerCell from '../../../components/CustomerCell';
import { useCustomerNames } from '../../../hooks/useCustomerNames';
import { useAdminNames } from '../../../hooks/useAdminNames';
import { isUnavailable, paiseToRupeesText } from '../../../utils/offlineSale';
import { useOrderQuery, useProductNames } from '../hooks';
import OfflineSaleForm, { OrderLink } from './OfflineSaleForm';
import { emptyLine, SaleFormState, SaleFormValues } from './formState';
import { useEditOfflineSale } from './hooks';

function prefill(order: AdminOrder, productName: (id: string) => string, adminName: (id: string) => string): SaleFormState {
  const off = order.offline!;
  return {
    customer: null,
    soldBy: { id: off.soldByAdminId, name: adminName(off.soldByAdminId) },
    saleDate: order.deliveryDate,
    method: off.paymentMethod,
    reference: off.paymentReference ?? '',
    lines: off.lines.map((l) => ({
      ...emptyLine(),
      product: { id: l.productId, label: productName(l.productId) },
      qty: String(l.quantity),
      price: paiseToRupeesText(l.unitPricePaise),
    })),
    reason: '',
  };
}

/** Edit an offline sale (SuperAdmin, MA-166 FR-7): the record form,
 * prefilled, with a reason. A stale version (someone else changed it) asks
 * the admin to reload. */
export default function EditOfflineSalePage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { data: order, isLoading, isError, refetch } = useOrderQuery(orderId);
  const customers = useCustomerNames(order ? [order.userId] : []);
  const productName = useProductNames(order?.offline?.lines.map((l) => l.productId) ?? []);
  const adminName = useAdminNames(order?.offline ? [order.offline.soldByAdminId] : []);
  const mutation = useEditOfflineSale(orderId);
  const [conflict, setConflict] = useState(false);

  const namesReady = order?.offline ? adminName(order.offline.soldByAdminId) !== '…' : false;
  // Product names arrive once (cached); until then a line shows its id.
  const productLabels = order?.offline?.lines.map((l) => productName(l.productId)).join('|') ?? '';
  const initial = useMemo(
    () => (order?.offline && namesReady ? prefill(order, productName, adminName) : null),
    // Re-prefill when a new version arrives (Reload) or names load, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [order?.offline?.revision, namesReady, productLabels],
  );

  function submit(values: SaleFormValues) {
    const { customerSub, ...rest } = values;
    void customerSub;
    mutation.mutate(
      { ...rest, expectedRevision: order!.offline!.revision },
      {
        onSuccess: () => {
          enqueueSnackbar('Sale updated', { variant: 'success' });
          navigate(`/orders/${orderId}`);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'REVISION_CONFLICT') setConflict(true);
          else if (isUnavailable(error)) {
            enqueueSnackbar("Couldn't reach a service. Nothing was saved; try again.", { variant: 'error' });
          }
        },
      },
    );
  }

  async function reload() {
    setConflict(false);
    mutation.reset();
    await refetch();
  }

  const cancelled = mutation.error instanceof ApiError && mutation.error.code === 'ORDER_CANCELLED';

  return (
    <Box>
      <Button component={RouterLink} to={`/orders/${orderId}`} startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
        Back to the sale
      </Button>
      <Typography variant="h1" component="h1" sx={{ mb: 3 }}>
        Edit offline sale
      </Typography>

      {(isLoading || (order?.offline && !initial)) && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading sale…</Typography>
        </Box>
      )}
      {(isError || (order && !order.offline)) && <Alert severity="info">Offline sale not found.</Alert>}
      {order?.status === 'CANCELLED' && (
        <Alert severity="info">
          This sale was cancelled and can&apos;t be edited. <OrderLink orderId={orderId}>Back to the sale</OrderLink>
        </Alert>
      )}

      {order?.offline && initial && order.status !== 'CANCELLED' && (
        <OfflineSaleForm
          mode="edit"
          initial={initial}
          fixedCustomer={<CustomerCell userId={order.userId} customers={customers} />}
          submitting={mutation.isPending}
          serverError={conflict || cancelled ? null : mutation.error}
          notice={
            conflict ? (
              <Alert
                severity="warning"
                sx={{ mb: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={() => void reload()}>
                    Reload
                  </Button>
                }
              >
                This sale was changed by someone else. Reload to see the latest version (your changes here will be
                discarded).
              </Alert>
            ) : cancelled ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                This sale was cancelled. <OrderLink orderId={orderId}>Back to the sale</OrderLink>
              </Alert>
            ) : null
          }
          onSubmit={submit}
          onCancel={() => navigate(`/orders/${orderId}`)}
        />
      )}
    </Box>
  );
}
