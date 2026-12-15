import { ReactNode, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import BarChartIcon from '@mui/icons-material/BarChart';
import TableRowsIcon from '@mui/icons-material/TableRows';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Link from '@mui/material/Link';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

interface Props {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  /** "View all" target: the page the widget summarises. */
  to: string;
  linkLabel: string;
  isPending: boolean;
  isError: boolean;
  onRetry: () => void;
  /** The chart. */
  children: ReactNode;
  /** The same figures as a table, for screen readers and exact values;
   * when given, a button switches between the two. */
  table?: ReactNode;
}

/** The frame every dashboard widget shares: heading, loading and error
 * states, and a link to the full page. */
export default function WidgetCard({ title, subtitle, icon, to, linkLabel, isPending, isError, onRetry, children, table }: Props) {
  const [showTable, setShowTable] = useState(false);
  const headingId = `widget-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <Card variant="outlined" component="section" aria-labelledby={headingId} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <CardContent sx={{ flexGrow: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2, color: 'primary.main' }}>
          {icon}
          <Box>
            <Typography id={headingId} variant="h6" component="h2" sx={{ color: 'text.primary', lineHeight: 1.2 }}>
              {title}
            </Typography>
            {subtitle && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>
          {table && !isError && !isPending && (
            <Tooltip title={showTable ? 'Show as chart' : 'Show as table'}>
              <IconButton
                size="small"
                aria-label={showTable ? `Show ${title} as chart` : `Show ${title} as table`}
                onClick={() => setShowTable((v) => !v)}
                sx={{ ml: 'auto !important' }}
              >
                {showTable ? <BarChartIcon fontSize="small" /> : <TableRowsIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          )}
        </Stack>
        {isError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={onRetry}>
                Retry
              </Button>
            }
          >
            Couldn't load this. Try again.
          </Alert>
        ) : isPending ? (
          <Stack spacing={1} aria-label={`Loading ${title}`}>
            <Skeleton variant="rounded" height={28} />
            <Skeleton variant="rounded" height={28} />
            <Skeleton variant="rounded" height={28} />
          </Stack>
        ) : showTable && table ? (
          table
        ) : (
          children
        )}
      </CardContent>
      <CardActions sx={{ px: 2, pb: 2 }}>
        <Link component={RouterLink} to={to} variant="body2">
          {linkLabel}
        </Link>
      </CardActions>
    </Card>
  );
}

interface StatRowProps {
  label: string;
  value: ReactNode;
  /** Opens the matching filtered list. */
  to?: string;
  tone?: 'default' | 'warning' | 'error';
}

/** One "label … value" line of a widget. */
export function StatRow({ label, value, to, tone = 'default' }: StatRowProps) {
  const color = tone === 'error' ? 'error.main' : tone === 'warning' ? 'warning.main' : 'text.primary';
  return (
    <Stack
      direction="row"
      sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 0.75, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}
    >
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      {to ? (
        <Link component={RouterLink} to={to} underline="hover" variant="body1" sx={{ fontWeight: 600, color, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </Link>
      ) : (
        <Typography variant="body1" sx={{ fontWeight: 600, color, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </Typography>
      )}
    </Stack>
  );
}
