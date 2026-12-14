import Chip from '@mui/material/Chip';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import ErrorIcon from '@mui/icons-material/Error';
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import CancelIcon from '@mui/icons-material/Cancel';
import { OrderStatus } from '../../api/types';
import { ORDER_STATUS_LABELS } from '../../utils/orderLabels';

/** Icon + text, never color alone (same rule as CustomerStatusBadge). */
export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const label = ORDER_STATUS_LABELS[status];
  switch (status) {
    case 'CONFIRMED':
      return <Chip size="small" color="success" icon={<CheckCircleIcon />} label={label} variant="outlined" />;
    case 'CREATED':
      return <Chip size="small" color="info" icon={<HourglassEmptyIcon />} label={label} variant="outlined" />;
    case 'NEEDS_ATTENTION':
      return <Chip size="small" color="warning" icon={<ReportProblemIcon />} label={label} variant="outlined" />;
    case 'PAYMENT_FAILED':
    case 'FAILED':
      return <Chip size="small" color="error" icon={<ErrorIcon />} label={label} variant="outlined" />;
    case 'CANCELLED':
      return <Chip size="small" color="default" icon={<CancelIcon />} label={label} variant="outlined" />;
  }
}
