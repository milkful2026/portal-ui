import Chip from '@mui/material/Chip';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import ErrorIcon from '@mui/icons-material/Error';
import { PaymentStatus } from '../../api/types';
import { PAYMENT_STATUS_LABELS } from '../../utils/orderLabels';

export default function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const label = PAYMENT_STATUS_LABELS[status] ?? status;
  if (status === 'CONFIRMED') {
    return <Chip size="small" color="success" icon={<CheckCircleIcon />} label={label} variant="outlined" />;
  }
  if (status === 'FAILED') {
    return <Chip size="small" color="error" icon={<ErrorIcon />} label={label} variant="outlined" />;
  }
  return <Chip size="small" color="info" icon={<HourglassEmptyIcon />} label={label} variant="outlined" />;
}
