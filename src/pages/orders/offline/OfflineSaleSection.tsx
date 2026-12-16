import { ReactNode } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableFooter from '@mui/material/TableFooter';
import TableContainer from '@mui/material/TableContainer';
import Paper from '@mui/material/Paper';
import { OfflineSaleDetail } from '../../../api/types';
import { useAdminNames } from '../../../hooks/useAdminNames';
import { formatDate } from '../../../utils/formatters';
import { formatPaise } from '../../../utils/money';
import { changeActionLabel, PAYMENT_METHOD_LABELS, summarizeChange } from '../../../utils/offlineSale';
import PaymentStatusChip from './PaymentStatusChip';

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

const IST_TIME = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

function istTime(value: string | null): string {
  return value ? `${IST_TIME.format(new Date(value))} IST` : '—';
}

interface Props {
  offline: OfflineSaleDetail;
  productName: (id: string) => string;
}

/** An offline sale's own details on the order page (MA-166 FR-6): who
 * sold and entered it, how it was paid, its priced lines and its history. */
export default function OfflineSaleSection({ offline, productName }: Props) {
  const adminIds = [
    offline.soldByAdminId,
    offline.enteredByAdminId,
    ...(offline.settlement ? [offline.settlement.settledByAdminId] : []),
    ...offline.changes.map((c) => c.changedByAdminId),
  ];
  const adminName = useAdminNames(adminIds);
  const settlement = offline.settlement;

  return (
    <>
      <Typography variant="h3" sx={{ mb: 2 }}>
        Offline sale
      </Typography>
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Field label="Sold by">{adminName(offline.soldByAdminId)}</Field>
            <Field label="Entered by">{adminName(offline.enteredByAdminId)}</Field>
            <Field label="Payment method">{PAYMENT_METHOD_LABELS[offline.paymentMethod]}</Field>
            <Field label="Payment reference">{offline.paymentReference ?? '—'}</Field>
            <Field label="Payment status">
              <PaymentStatusChip status={offline.paymentStatus} />
              {settlement && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Paid on {formatDate(settlement.paidOn)} via {PAYMENT_METHOD_LABELS[settlement.receivedVia]}
                  {settlement.reference ? `, ref ${settlement.reference}` : ''} · recorded by{' '}
                  {adminName(settlement.settledByAdminId)}
                </Typography>
              )}
            </Field>
          </Stack>
        </CardContent>
      </Card>

      <TableContainer component={Paper} sx={{ mb: 3 }}>
        <Table aria-label="Sale lines">
          <TableHead>
            <TableRow>
              <TableCell component="th" scope="col">Product</TableCell>
              <TableCell component="th" scope="col" align="right">Qty</TableCell>
              <TableCell component="th" scope="col" align="right">Price before GST</TableCell>
              <TableCell component="th" scope="col" align="right">Line total</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {offline.lines.map((line) => (
              <TableRow key={line.lineNo}>
                <TableCell>{productName(line.productId)}</TableCell>
                <TableCell align="right">{line.quantity}</TableCell>
                <TableCell align="right">{formatPaise(line.unitPricePaise)}</TableCell>
                <TableCell align="right">{formatPaise(line.lineTotalPaise)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={3} sx={{ typography: 'subtitle1', color: 'text.primary' }}>
                Total before GST
              </TableCell>
              <TableCell align="right" sx={{ typography: 'subtitle1', color: 'text.primary' }}>
                {formatPaise(offline.totalBeforeGstPaise)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </TableContainer>

      <Typography variant="h3" id="offline-history-title" sx={{ mb: 2 }}>
        Change history
      </Typography>
      {offline.changes.length === 0 ? (
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          No changes since the sale was recorded.
        </Typography>
      ) : (
        <Box component="ol" aria-label="Change history" sx={{ listStyle: 'none', p: 0, m: 0, mb: 3 }}>
          {[...offline.changes].reverse().map((change) => (
            <Box
              component="li"
              key={change.revision}
              sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, mb: 1.5 }}
            >
              <Typography sx={{ fontWeight: 600 }}>
                {changeActionLabel(change.action)} · {adminName(change.changedByAdminId)} · {istTime(change.changedAt)}
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                Reason: {change.reason}
              </Typography>
              <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 3 }}>
                {summarizeChange(change, productName).map((line) => (
                  <Typography component="li" variant="body2" color="text.secondary" key={line}>
                    {line}
                  </Typography>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </>
  );
}
