import { Link as RouterLink } from 'react-router-dom';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import { CustomerLookup } from '../hooks/useCustomerNames';
import { useAuth } from '../auth/AuthContext';

/** A customer on an Orders/Transactions row: their name (a link to their
 * account when the admin can open Customers) and mobile number. */
export default function CustomerCell({ userId, customers }: { userId: string; customers: CustomerLookup }) {
  const { hasPage } = useAuth();
  const customer = customers.get(userId);
  if (!customer) {
    return (
      <Typography variant="body2" color="text.secondary">
        {customers.settled ? 'Unknown customer' : '…'}
      </Typography>
    );
  }
  return (
    <>
      {hasPage('customer_accounts') ? (
        <Link component={RouterLink} to={`/customer-accounts/${customer.id}`}>
          {customer.name}
        </Link>
      ) : (
        <Typography variant="body2">{customer.name}</Typography>
      )}
      {/* nowrap: a mobile number never breaks at its hyphens. */}
      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
        {customer.mobile}
      </Typography>
    </>
  );
}
