import Chip from '@mui/material/Chip';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { OfflinePaymentStatus } from '../../../api/types';
import { OFFLINE_PAYMENT_STATUS_LABELS } from '../../../utils/offlineSale';

/** Paid or Unpaid, always with an icon and the word (never colour alone). */
export default function PaymentStatusChip({ status }: { status: OfflinePaymentStatus }) {
  const unpaid = status === 'UNPAID';
  return (
    <Chip
      size="small"
      variant="outlined"
      color={unpaid ? 'warning' : 'success'}
      icon={unpaid ? <ScheduleIcon /> : <CheckCircleOutlineIcon />}
      label={OFFLINE_PAYMENT_STATUS_LABELS[status]}
    />
  );
}
