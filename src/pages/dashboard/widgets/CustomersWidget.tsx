import { useNavigate } from 'react-router-dom';
import Typography from '@mui/material/Typography';
import { PieChart, pieClasses } from '@mui/x-charts/PieChart';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import { CHART_CATEGORY } from '../chartColors';
import { CUSTOMER_STATUSES, useCustomerCounts } from '../hooks';
import WidgetCard, { StatRow } from './WidgetCard';

const listUrl = (status: string) => `/customer-accounts?${new URLSearchParams({ status }).toString()}`;

/** Customer accounts by status, as a donut. Clicking a slice opens the
 * Customers list filtered to that status. */
export default function CustomersWidget() {
  const navigate = useNavigate();
  const { counts, isPending, isError, refetch } = useCustomerCounts();
  const total = CUSTOMER_STATUSES.reduce((sum, s) => sum + (counts[s] ?? 0), 0);

  return (
    <WidgetCard
      title="Customers"
      subtitle="Accounts by status · click a slice to open them"
      icon={<PeopleAltIcon />}
      to="/customer-accounts"
      linkLabel="Open customers"
      isPending={isPending}
      isError={isError}
      onRetry={refetch}
      table={CUSTOMER_STATUSES.map((s) => (
        <StatRow key={s} label={s} value={counts[s] ?? 0} to={listUrl(s)} tone={s === 'Suspended' && (counts[s] ?? 0) > 0 ? 'warning' : undefined} />
      ))}
    >
      <Typography variant="h3" component="p" sx={{ fontWeight: 600 }}>
        {counts.Active}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        active, of {total} accounts
      </Typography>
      {total > 0 && (
        <PieChart
          height={220}
          series={[
            {
              data: CUSTOMER_STATUSES.map((s, i) => ({
                id: s,
                value: counts[s] ?? 0,
                // Counts in the legend too: orange and aqua are light on white.
                label: `${s} (${counts[s] ?? 0})`,
                color: CHART_CATEGORY[i],
              })),
              innerRadius: 50,
              outerRadius: 90,
              paddingAngle: 2,
              cornerRadius: 4,
              arcLabel: (item) => (item.value ? String(item.value) : ''),
              arcLabelMinAngle: 20,
              highlightScope: { fade: 'global', highlight: 'item' },
              valueFormatter: (v) => `${v.value} ${v.value === 1 ? 'account' : 'accounts'}`,
            },
          ]}
          slotProps={{ legend: { direction: 'vertical', position: { vertical: 'middle', horizontal: 'end' } } }}
          onItemClick={(_, item) => navigate(listUrl(CUSTOMER_STATUSES[item.dataIndex]))}
          sx={{ [`& .${pieClasses.arc}`]: { cursor: 'pointer' }, [`& .${pieClasses.arcLabel}`]: { fill: '#fff', fontWeight: 600 } }}
        />
      )}
    </WidgetCard>
  );
}
