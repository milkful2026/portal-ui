import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';

interface Props {
  what: string;
  filtersInvalid: boolean;
  waiting: boolean;
  isError: boolean;
  onRetry: () => void;
  empty: boolean;
  hasFilters: boolean;
}

/** Loading / error / empty messages for a server-paged admin list. */
export default function ListStates({ what, filtersInvalid, waiting, isError, onRetry, empty, hasFilters }: Props) {
  if (filtersInvalid) return <Alert severity="info">Correct the filters above to see {what}.</Alert>;
  if (isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Retry
          </Button>
        }
      >
        Something went wrong. Try again.
      </Alert>
    );
  }
  if (waiting) {
    return (
      <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
        <CircularProgress size={24} />
        <Typography>Loading {what}…</Typography>
      </Box>
    );
  }
  if (empty) {
    return <Alert severity="info">{hasFilters ? `No ${what} match your filters.` : `No ${what} yet.`}</Alert>;
  }
  return null;
}
