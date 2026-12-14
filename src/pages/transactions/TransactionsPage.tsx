import { useSearchParams } from 'react-router-dom';
import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import PaymentsTab from './PaymentsTab';
import WalletEntriesTab from './WalletEntriesTab';

type TabKey = 'wallet' | 'payments';

/** Transactions: customers' wallet ledger entries, and their online
 * payments. The open tab is in the URL (?tab=payments). */
export default function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabKey = params.get('tab') === 'payments' ? 'payments' : 'wallet';

  return (
    <Box>
      <Typography variant="h1" component="h1" sx={{ mb: 2 }}>
        Transactions
      </Typography>
      <Tabs
        value={tab}
        // Each tab has its own filters: switching starts the other one fresh.
        onChange={(_, next: TabKey) => setParams(next === 'wallet' ? {} : { tab: next })}
        aria-label="Transaction types"
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="wallet" label="Wallet" id="tab-wallet" aria-controls="panel-wallet" />
        <Tab value="payments" label="Payments" id="tab-payments" aria-controls="panel-payments" />
      </Tabs>
      <Box role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'wallet' ? <WalletEntriesTab /> : <PaymentsTab />}
      </Box>
    </Box>
  );
}
