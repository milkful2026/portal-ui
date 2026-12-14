import { ReactNode } from 'react';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { CustomerFilter } from '../../hooks/useCustomerNames';

interface Props {
  mobile: string;
  from: string;
  to: string;
  customerFilter: CustomerFilter;
  dateRangeInvalid: boolean;
  onChange: (key: 'mobile' | 'from' | 'to', value: string) => void;
  hasFilters: boolean;
  onClear: () => void;
  /** The tab's own filters (type / status). */
  children: ReactNode;
}

/** Customer mobile + date range, shared by both Transactions tabs. Dates
 * are whole days in India time. */
export default function TransactionFilters(props: Props) {
  const { mobile, from, to, customerFilter, dateRangeInvalid, onChange, hasFilters, onClear, children } = props;
  return (
    <Stack direction="row" spacing={2} useFlexGap sx={{ mb: 3, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <TextField
        label="Customer mobile"
        size="small"
        value={mobile}
        onChange={(e) => onChange('mobile', e.target.value)}
        error={customerFilter.error}
        helperText={customerFilter.helperText}
        sx={{ minWidth: 200 }}
      />
      {children}
      <TextField
        label="From"
        type="date"
        size="small"
        value={from}
        onChange={(e) => onChange('from', e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        label="To"
        type="date"
        size="small"
        value={to}
        onChange={(e) => onChange('to', e.target.value)}
        error={dateRangeInvalid}
        helperText={dateRangeInvalid ? 'Must be on or after "From".' : null}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      {hasFilters && (
        <Button onClick={onClear} sx={{ mt: 0.5 }}>
          Clear filters
        </Button>
      )}
    </Stack>
  );
}
