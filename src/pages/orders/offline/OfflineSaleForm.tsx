import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import AddIcon from '@mui/icons-material/Add';
import { ApiError, OfflinePaymentMethod, ShortLine } from '../../../api/types';
import { useAuth } from '../../../auth/AuthContext';
import { formatPaise } from '../../../utils/money';
import {
  istToday,
  MAX_LINES,
  PAYMENT_METHOD_LABELS,
  paiseToRupeesText,
  REASON_MAX,
  REFERENCE_MAX,
  referenceRequired,
  rupeesToPaise,
  validatePrice,
  validateQuantity,
  validateReason,
  validateReference,
  validateSaleDate,
} from '../../../utils/offlineSale';
import { CustomerPicker, ProductPicker, SoldByPicker } from './pickers';
import { emptyLine, LineState, PickedProduct, SaleFormState, SaleFormValues } from './formState';

const visuallyHidden = {
  border: 0,
  clip: 'rect(0 0 0 0)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
} as const;

const isBlank = (l: LineState) => !l.product && !l.qty.trim() && !l.price.trim();

type Errors = Record<string, string>;

/** Every problem the form can see before saving, keyed by field id. */
function validate(state: SaleFormState, mode: 'record' | 'edit'): Errors {
  const errors: Errors = {};
  if (mode === 'record' && !state.customer) errors['offline-customer'] = 'Choose a customer';
  if (!state.soldBy) errors['offline-sold-by'] = 'Choose who made the sale';
  const dateError = validateSaleDate(state.saleDate);
  if (dateError) errors['offline-sale-date'] = dateError;
  const filled = state.lines.filter((l) => !isBlank(l));
  if (filled.length === 0) errors['offline-lines'] = 'Add at least one product';
  const seen = new Map<string, number>();
  state.lines.forEach((line, i) => {
    if (isBlank(line)) return;
    if (!line.product) errors[`${line.key}-product`] = 'Choose a product';
    else if (seen.has(line.product.id)) errors[`${line.key}-product`] = `Already on line ${seen.get(line.product.id)}`;
    else seen.set(line.product.id, i + 1);
    const qty = validateQuantity(line.qty);
    if (qty) errors[`${line.key}-qty`] = qty;
    const price = validatePrice(line.price);
    if (price) errors[`${line.key}-price`] = price;
  });
  if (!state.method) errors['offline-method'] = 'Choose a payment method';
  const reference = validateReference(state.method, state.reference);
  if (reference) errors['offline-reference'] = reference;
  if (mode === 'edit') {
    const reason = validateReason(state.reason);
    if (reason) errors['offline-reason'] = reason;
  }
  return errors;
}

const SERVER_FIELD_IDS: Record<string, string> = {
  customerSub: 'offline-customer',
  soldByAdminId: 'offline-sold-by',
  saleDate: 'offline-sale-date',
  paymentMethod: 'offline-method',
  paymentReference: 'offline-reference',
  reason: 'offline-reason',
  lines: 'offline-lines',
};

const REASON_MESSAGES: Record<string, string> = {
  CUSTOMER_NOT_ELIGIBLE: 'This customer is no longer an active B2B account.',
  SOLD_BY_UNKNOWN: 'The selected staff member is no longer active.',
  PRODUCT_UNAVAILABLE: 'Some products are no longer available in the catalog.',
  NO_CHANGES: 'Nothing has changed.',
  DUPLICATE_PRODUCT: 'Each product can appear only once.',
};

/** Field errors and the alert to show for a failed save. */
function serverErrors(error: unknown, filled: LineState[]): { fields: Errors; alert: string | null; short: ShortLine[] } {
  if (!(error instanceof ApiError)) return { fields: {}, alert: null, short: [] };
  if (error.code === 'INSUFFICIENT_STOCK') {
    const short = (error.details.shortLines as ShortLine[] | undefined) ?? [];
    const fields: Errors = {};
    for (const s of short) {
      const line = filled.find((l) => l.product?.id === s.productId);
      if (line) fields[`${line.key}-qty`] = `Only ${s.available} available`;
    }
    return { fields, alert: null, short };
  }
  if (error.httpStatus === 400) {
    const fields: Errors = {};
    const raw = (error.details.fields as Record<string, string> | undefined) ?? {};
    for (const [name, message] of Object.entries(raw)) {
      const line = /^lines\[(\d+)\]\.(\w+)$/.exec(name);
      if (line) {
        const target = filled[Number(line[1])];
        const part = line[2] === 'productId' ? 'product' : line[2] === 'quantity' ? 'qty' : 'price';
        if (target) fields[`${target.key}-${part}`] = message;
      } else if (SERVER_FIELD_IDS[name]) {
        fields[SERVER_FIELD_IDS[name]] = message;
      }
    }
    const reason = error.details.reason as string | undefined;
    const alert = reason && REASON_MESSAGES[reason] ? REASON_MESSAGES[reason] : Object.keys(fields).length ? null : error.message;
    return { fields, alert, short: [] };
  }
  return { fields: {}, alert: null, short: [] };
}

interface Props {
  mode: 'record' | 'edit';
  initial: SaleFormState;
  /** Edit: the customer, shown read-only. */
  fixedCustomer?: ReactNode;
  submitting: boolean;
  serverError: unknown;
  /** Shown above the actions (e.g. the revision-conflict alert). */
  notice?: ReactNode;
  onSubmit: (values: SaleFormValues) => void;
  onCancel: () => void;
}

/** Record or edit an offline sale (MA-166 FR-2, FR-3). Prices are typed in
 * rupees before GST and sent as paise. */
export default function OfflineSaleForm({ mode, initial, fixedCustomer, submitting, serverError, notice, onSubmit, onCancel }: Props) {
  const { user, hasPage } = useAuth();
  const [state, setState] = useState<SaleFormState>(initial);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const self = user ? { id: user.id, name: user.name } : null;

  // Re-prefill when the parent loads a new version (edit's Reload).
  useEffect(() => setState(initial), [initial]);

  // Sold by defaults to the signed-in admin (AC-3).
  useEffect(() => {
    if (mode === 'record' && !state.soldBy && self) setState((s) => ({ ...s, soldBy: s.soldBy ?? self }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the user is known
  }, [user?.id]);

  const filled = state.lines.filter((l) => !isBlank(l));
  const clientErrors = useMemo(() => validate(state, mode), [state, mode]);
  const server = useMemo(() => serverErrors(serverError, filled), [serverError]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (id: string): string | null =>
    (submitted || touched.has(id) ? clientErrors[id] : undefined) ?? server.fields[id] ?? null;
  const touch = (id: string) => setTouched((t) => (t.has(id) ? t : new Set(t).add(id)));
  const dirty = JSON.stringify(state) !== JSON.stringify(initial);

  const total = filled.reduce((sum, l) => {
    const price = rupeesToPaise(l.price);
    const qty = Number(l.qty);
    return price !== null && Number.isInteger(qty) && qty > 0 ? sum + price * qty : sum;
  }, 0);
  const usedIds = new Set(state.lines.flatMap((l) => (l.product ? [l.product.id] : [])));

  function setLine(key: string, change: Partial<LineState>) {
    setState((s) => ({ ...s, lines: s.lines.map((l) => (l.key === key ? { ...l, ...change } : l)) }));
  }

  function pickProduct(line: LineState, product: PickedProduct | null) {
    // Prefill the B2B price, falling back to the app price (A1). A product
    // with neither leaves the field empty, so 0 is only ever typed.
    const prefill = product ? (product.priceB2b ?? product.price ?? null) : null;
    setLine(line.key, {
      product,
      price: product && prefill !== null ? paiseToRupeesText(Math.round(prefill * 100)) : line.price,
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const firstInvalid = Object.keys(clientErrors)[0];
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }
    onSubmit({
      customerSub: state.customer?.cognitoSub ?? '',
      soldByAdminId: state.soldBy!.id,
      saleDate: state.saleDate,
      paymentMethod: state.method as OfflinePaymentMethod,
      paymentReference: state.reference.trim() || null,
      lines: filled.map((l) => ({
        productId: l.product!.id,
        quantity: Number(l.qty),
        unitPricePaise: rupeesToPaise(l.price)!,
      })),
      reason: state.reason.trim(),
    });
  }

  function cancel() {
    if (dirty) setConfirmDiscard(true);
    else onCancel();
  }

  return (
    <Box component="form" noValidate onSubmit={submit}>
      {server.short.length > 0 && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            hasPage('inventory') ? (
              <Button component={RouterLink} to="/inventory" target="_blank" rel="noopener" color="inherit" size="small">
                Open Inventory
              </Button>
            ) : undefined
          }
        >
          Not enough stock for {server.short.length} {server.short.length === 1 ? 'product' : 'products'}. Correct stock
          in Inventory, then record the sale.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {mode === 'record' ? (
            <CustomerPicker
              value={state.customer}
              onChange={(customer) => setState((s) => ({ ...s, customer }))}
              onBlur={() => touch('offline-customer')}
              error={shown('offline-customer')}
            />
          ) : (
            <Box sx={{ minWidth: 300, flex: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Customer
              </Typography>
              <Box sx={{ typography: 'body1', mt: 0.5 }}>{fixedCustomer}</Box>
            </Box>
          )}
          <SoldByPicker
            value={state.soldBy}
            onChange={(soldBy) => setState((s) => ({ ...s, soldBy }))}
            onBlur={() => touch('offline-sold-by')}
            error={shown('offline-sold-by')}
            self={self}
          />
          <TextField
            id="offline-sale-date"
            label="Sale date"
            type="date"
            required
            value={state.saleDate}
            onChange={(e) => setState((s) => ({ ...s, saleDate: e.target.value }))}
            onBlur={() => touch('offline-sale-date')}
            error={Boolean(shown('offline-sale-date'))}
            helperText={shown('offline-sale-date')}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: istToday() } }}
          />
        </Stack>
      </Paper>

      <Typography variant="h3" sx={{ mb: 2 }}>
        Products
      </Typography>
      <TableContainer component={Paper} variant="outlined" sx={{ mb: 1, overflowX: 'auto' }}>
        <Table aria-label="Sale lines" size="small">
          <TableHead>
            <TableRow>
              <TableCell component="th" scope="col">Product</TableCell>
              <TableCell component="th" scope="col">Qty</TableCell>
              <TableCell component="th" scope="col">Selling price (₹, before GST)</TableCell>
              <TableCell component="th" scope="col" align="right">Line total</TableCell>
              <TableCell component="th" scope="col">
                <Box component="span" sx={visuallyHidden}>
                  Remove
                </Box>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {state.lines.map((line, i) => {
              const price = rupeesToPaise(line.price);
              const qty = Number(line.qty);
              const lineTotal = price !== null && Number.isInteger(qty) && qty > 0 ? price * qty : null;
              return (
                <TableRow key={line.key} aria-label={`Line ${i + 1}`} sx={{ verticalAlign: 'top' }}>
                  <TableCell>
                    <ProductPicker
                      id={`${line.key}-product`}
                      value={line.product}
                      onChange={(p) => pickProduct(line, p)}
                      onBlur={() => touch(`${line.key}-product`)}
                      error={shown(`${line.key}-product`)}
                      usedIds={usedIds}
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      id={`${line.key}-qty`}
                      label="Qty"
                      size="small"
                      value={line.qty}
                      onChange={(e) => setLine(line.key, { qty: e.target.value })}
                      onBlur={() => touch(`${line.key}-qty`)}
                      error={Boolean(shown(`${line.key}-qty`))}
                      helperText={shown(`${line.key}-qty`)}
                      slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                      sx={{ width: 120 }}
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      id={`${line.key}-price`}
                      label="Price (₹)"
                      size="small"
                      value={line.price}
                      onChange={(e) => setLine(line.key, { price: e.target.value })}
                      onBlur={() => touch(`${line.key}-price`)}
                      error={Boolean(shown(`${line.key}-price`))}
                      helperText={shown(`${line.key}-price`)}
                      slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': `Selling price, line ${i + 1}` } }}
                      sx={{ width: 150 }}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ pt: 2.5 }}>
                    {lineTotal === null ? '—' : formatPaise(lineTotal)}
                  </TableCell>
                  <TableCell>
                    <IconButton
                      aria-label={`Remove line ${i + 1}`}
                      disabled={state.lines.length === 1}
                      onClick={() => setState((s) => ({ ...s, lines: s.lines.filter((l) => l.key !== line.key) }))}
                    >
                      <DeleteOutlineIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {shown('offline-lines') && (
        <Typography id="offline-lines" tabIndex={-1} color="error" variant="body2" sx={{ mb: 1 }}>
          {shown('offline-lines')}
        </Typography>
      )}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<AddIcon />}
          disabled={state.lines.length >= MAX_LINES}
          onClick={() => setState((s) => ({ ...s, lines: [...s.lines, emptyLine()] }))}
        >
          Add product
        </Button>
        <Typography variant="h3" component="p">
          Total before GST: {formatPaise(total)}
        </Typography>
      </Stack>

      <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <TextField
            id="offline-method"
            select
            label="Payment method"
            required
            value={state.method}
            onChange={(e) => setState((s) => ({ ...s, method: e.target.value as OfflinePaymentMethod }))}
            onBlur={() => touch('offline-method')}
            error={Boolean(shown('offline-method'))}
            helperText={shown('offline-method')}
            sx={{ minWidth: 200 }}
          >
            {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            id="offline-reference"
            label="Payment reference no."
            required={referenceRequired(state.method)}
            value={state.reference}
            onChange={(e) => setState((s) => ({ ...s, reference: e.target.value }))}
            onBlur={() => touch('offline-reference')}
            error={Boolean(shown('offline-reference'))}
            helperText={shown('offline-reference') ?? (referenceRequired(state.method) ? null : 'Optional for cash and credit')}
            slotProps={{ htmlInput: { maxLength: REFERENCE_MAX } }}
            sx={{ minWidth: 260 }}
          />
        </Stack>
        {state.method === 'CREDIT' && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            A credit sale is listed as Unpaid until it&apos;s marked paid.
          </Typography>
        )}
      </Paper>

      {mode === 'edit' && (
        <TextField
          id="offline-reason"
          label="Reason for change"
          required
          fullWidth
          multiline
          minRows={2}
          value={state.reason}
          onChange={(e) => setState((s) => ({ ...s, reason: e.target.value }))}
          onBlur={() => touch('offline-reason')}
          error={Boolean(shown('offline-reason'))}
          helperText={shown('offline-reason') ?? `Kept in the sale's history. Up to ${REASON_MAX} characters.`}
          sx={{ mb: 3 }}
        />
      )}

      {server.alert && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {server.alert}
        </Alert>
      )}
      {notice}

      <Stack direction="row" spacing={2}>
        <Button
          type="submit"
          variant="contained"
          disabled={submitting}
          startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {mode === 'record' ? (submitting ? 'Recording…' : 'Record sale') : submitting ? 'Saving…' : 'Save changes'}
        </Button>
        <Button variant="outlined" onClick={cancel} disabled={submitting}>
          Cancel
        </Button>
      </Stack>

      <Dialog open={confirmDiscard} onClose={() => setConfirmDiscard(false)} aria-labelledby="discard-sale-title">
        <DialogTitle id="discard-sale-title">{mode === 'record' ? 'Discard this sale?' : 'Discard your changes?'}</DialogTitle>
        <DialogContent>
          <DialogContentText>Nothing you entered here will be saved.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
          <Button color="error" variant="contained" onClick={onCancel}>
            Discard
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

/** A link back to an order, for messages like "This sale was cancelled". */
export function OrderLink({ orderId, children }: { orderId: string; children: ReactNode }) {
  return (
    <Link component={RouterLink} to={`/orders/${orderId}`}>
      {children}
    </Link>
  );
}
