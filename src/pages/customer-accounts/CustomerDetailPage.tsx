import { Link as RouterLink, useParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import Paper from '@mui/material/Paper';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import PaymentsIcon from '@mui/icons-material/Payments';
import { useAuth } from '../../auth/AuthContext';
import { normaliseMobile } from '../../utils/newCustomer';
import { useCustomerDetailQuery } from './hooks';
import CustomerStatusBadge from './CustomerStatusBadge';
import { formatDateTime } from '../../utils/formatters';
import { profileChangeLabel, profileValueLines } from '../../utils/profileHistory';

/**
 * Customer detail view (FR-3): profile summary + current status + a
 * reverse-chronological status-change history table. Spec §6 left the
 * layout choice open ("CustomerDetailDrawer or route
 * (`/customer-accounts/{id}`) ... no strong precedent to mirror") — a
 * dedicated route was chosen since every other page in this app
 * (AdminUsersPage, DashboardPage, ForbiddenPage) is a full route, not a
 * drawer-over-a-list, so a route keeps this screen consistent with the
 * app's existing navigation model (back button, shareable/bookmarkable
 * URL, and its own place in RequirePage's route-level gating).
 */
export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: customer, isLoading, isError, refetch } = useCustomerDetailQuery(id);
  const { hasPage } = useAuth();

  return (
    <Box>
      <Button component={RouterLink} to="/customer-accounts" startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
        Back to Customers
      </Button>

      {isLoading && (
        <Box role="status" aria-busy="true" sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading customer account…</Typography>
        </Box>
      )}

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          Something went wrong. Try again.
        </Alert>
      )}

      {!isLoading && !isError && !customer && <Alert severity="info">Customer account not found.</Alert>}

      {!isLoading && !isError && customer && (
        <>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: 3 }}>
            <Typography variant="h1" component="h1">
              {customer.name}
            </Typography>
            <CustomerStatusBadge status={customer.status} />
          </Stack>

          <CustomerActivityLinks mobile={customer.mobile} hasPage={hasPage} />

          <Card variant="outlined" sx={{ mb: 3 }}>
            <CardContent>
              <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Box sx={{ minWidth: 160 }}>
                  <Typography variant="body2" color="text.secondary">
                    Mobile
                  </Typography>
                  <Typography variant="body1">{customer.mobile}</Typography>
                </Box>
                <Box sx={{ minWidth: 160 }}>
                  <Typography variant="body2" color="text.secondary">
                    Email
                  </Typography>
                  <Typography variant="body1">{customer.email ?? '—'}</Typography>
                </Box>
                <Box sx={{ minWidth: 160 }}>
                  <Typography variant="body2" color="text.secondary">
                    Account Type
                  </Typography>
                  <Typography variant="body1">{customer.accountType}</Typography>
                </Box>
                <Box sx={{ minWidth: 160 }}>
                  <Typography variant="body2" color="text.secondary">
                    Current Status Reason
                  </Typography>
                  <Typography variant="body1">{customer.statusReason ?? '—'}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>

          <Typography variant="h3" sx={{ mb: 2 }}>
            {customer.addresses.length > 1 ? 'Addresses' : 'Address'}
          </Typography>

          {customer.addresses.length === 0 ? (
            <Alert severity="info" sx={{ mb: 3 }}>
              No address saved yet.
            </Alert>
          ) : (
            <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', mb: 3 }}>
              {customer.addresses.map((address, idx) => (
                <Card
                  key={address.id ?? idx}
                  variant="outlined"
                  sx={{ flex: '1 1 280px', maxWidth: { sm: 420 } }}
                >
                  <CardContent>
                    {address.isDefault && <Chip label="Default" size="small" color="primary" sx={{ mb: 1 }} />}
                    {address.lines.map((line, lineIdx) => (
                      <Typography key={lineIdx} variant="body1">
                        {line}
                      </Typography>
                    ))}
                    {address.landmark && (
                      <Typography variant="body2" color="text.secondary">
                        Landmark: {address.landmark}
                      </Typography>
                    )}
                    <Typography variant="body1">
                      {address.city}, {address.state} {address.pincode}
                    </Typography>
                    <Link
                      href={`https://www.google.com/maps?q=${address.lat},${address.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="body2"
                      sx={{ display: 'inline-block', mt: 1 }}
                    >
                      View on map
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}

          {/* Older values the customer changed from the app; the current
              values are the ones shown above. */}
          <Typography variant="h3" sx={{ mb: 2 }}>
            Profile History
          </Typography>

          {customer.profileHistory.length === 0 ? (
            <Alert severity="info" sx={{ mb: 3 }}>
              No profile changes yet.
            </Alert>
          ) : (
            <TableContainer component={Paper} sx={{ overflowX: 'auto', mb: 3 }}>
              <Table role="table" aria-label="Profile History">
                <TableHead>
                  <TableRow>
                    <TableCell component="th" scope="col">Changed</TableCell>
                    <TableCell component="th" scope="col">What changed</TableCell>
                    <TableCell component="th" scope="col">Previous value</TableCell>
                    <TableCell component="th" scope="col">New value</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {customer.profileHistory.map((change) => (
                    <TableRow key={change.id} sx={{ verticalAlign: 'top' }}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(change.changedAt)}</TableCell>
                      <TableCell>{profileChangeLabel(change)}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>
                        {profileValueLines(change, 'old').map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </TableCell>
                      <TableCell>
                        {profileValueLines(change, 'new').map((line, i) => (
                          <div key={i}>{line}</div>
                        ))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          <Typography variant="h3" sx={{ mb: 2 }}>
            Status History
          </Typography>

          {customer.statusHistory.length === 0 ? (
            <Alert severity="info">No status changes recorded yet.</Alert>
          ) : (
            <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
              <Table role="table" aria-label="Status History">
                <TableHead>
                  <TableRow>
                    <TableCell component="th" scope="col">Status</TableCell>
                    <TableCell component="th" scope="col">Reason</TableCell>
                    <TableCell component="th" scope="col">Timestamp</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...customer.statusHistory]
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .map((entry, idx) => (
                      // No stable id on a history entry per the MA-139 DTO (§7) —
                      // createdAt + index is a safe key since this list is
                      // read-only and never reordered by the user.
                      <TableRow key={`${entry.createdAt}-${idx}`}>
                        <TableCell>{entry.newStatus}</TableCell>
                        <TableCell>{entry.reason ?? '—'}</TableCell>
                        <TableCell>{formatDateTime(entry.createdAt)}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}
    </Box>
  );
}

/** This customer's orders, wallet entries and payments: each opens that
 * page filtered by their mobile number (the pages' "Customer mobile"
 * filter, which can be cleared there). Shown only for pages the admin's
 * roles grant. */
function CustomerActivityLinks({
  mobile,
  hasPage,
}: {
  mobile: string;
  hasPage: (page: 'orders' | 'transactions') => boolean;
}) {
  const query = `mobile=${encodeURIComponent(normaliseMobile(mobile))}`;
  const links = [
    hasPage('orders') && { label: 'Orders', to: `/orders?${query}`, icon: <ReceiptLongIcon /> },
    hasPage('transactions') && { label: 'Wallet', to: `/transactions?${query}`, icon: <AccountBalanceWalletIcon /> },
    hasPage('transactions') && { label: 'Payments', to: `/transactions?tab=payments&${query}`, icon: <PaymentsIcon /> },
  ].filter((link): link is { label: string; to: string; icon: JSX.Element } => Boolean(link));
  if (links.length === 0) return null;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 3 }} aria-label="Customer activity">
      {links.map((link) => (
        <Button key={link.label} component={RouterLink} to={link.to} variant="outlined" size="small" startIcon={link.icon}>
          {link.label}
        </Button>
      ))}
    </Stack>
  );
}
