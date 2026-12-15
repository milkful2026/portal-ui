import { useNavigate } from 'react-router-dom';
import Typography from '@mui/material/Typography';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { OrderStatus } from '../../../api/types';
import { ORDER_STATUS_LABELS } from '../../../utils/orderLabels';
import { CHART_DATA } from '../chartColors';
import { ORDER_WIDGET_STATUSES, useOrderCounts } from '../hooks';
import WidgetCard, { StatRow } from './WidgetCard';

const TONE: Partial<Record<OrderStatus, 'warning' | 'error'>> = {
  NEEDS_ATTENTION: 'warning',
  PAYMENT_FAILED: 'error',
  FAILED: 'error',
};

/** Orders due for delivery today, as a bar per status. Clicking a bar
 * opens the Orders list filtered to that status and day. */
export default function OrdersWidget({ today }: { today: string }) {
  const navigate = useNavigate();
  const { counts, isPending, isError, refetch } = useOrderCounts(today);
  const listUrl = (status?: OrderStatus) =>
    `/orders?${new URLSearchParams({ ...(status ? { status } : {}), from: today, to: today }).toString()}`;
  const values = ORDER_WIDGET_STATUSES.map((s) => counts[s] ?? 0);
  const total = counts.ALL ?? 0;

  return (
    <WidgetCard
      title="Today's deliveries"
      subtitle="Orders due today, by status · click a bar to open them"
      icon={<ReceiptLongIcon />}
      to={listUrl()}
      linkLabel="View today's orders"
      isPending={isPending}
      isError={isError}
      onRetry={refetch}
      table={ORDER_WIDGET_STATUSES.map((status, i) => (
        <StatRow
          key={status}
          label={ORDER_STATUS_LABELS[status]}
          value={values[i]}
          to={listUrl(status)}
          tone={values[i] > 0 ? TONE[status] : undefined}
        />
      ))}
    >
      <Typography variant="h3" component="p" sx={{ fontWeight: 600 }}>
        {total}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        orders in all
      </Typography>
      {total === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          No deliveries due today.
        </Typography>
      ) : (
        <BarChart
          layout="horizontal"
          height={ORDER_WIDGET_STATUSES.length * 40 + 40}
          margin={{ left: 0, right: 16, top: 8, bottom: 0 }}
          borderRadius={4}
          hideLegend
          grid={{ vertical: true }}
          yAxis={[
            {
              scaleType: 'band',
              data: ORDER_WIDGET_STATUSES.map((s) => ORDER_STATUS_LABELS[s]),
              width: 120,
              disableLine: true,
              disableTicks: true,
            },
          ]}
          xAxis={[{ tickMinStep: 1, disableLine: true }]}
          series={[
            {
              data: values,
              label: 'Orders',
              color: CHART_DATA,
              barLabel: (item) => (item.value ? String(item.value) : null),
              valueFormatter: (v) => `${v} ${v === 1 ? 'order' : 'orders'}`,
            },
          ]}
          slotProps={{ tooltip: { trigger: 'item' } }}
          onItemClick={(_, item) => navigate(listUrl(ORDER_WIDGET_STATUSES[item.dataIndex]))}
          sx={{
            [`& .${barClasses.element}`]: { cursor: 'pointer' },
            // Counts printed on the bars: white on the blue fill.
            [`& .${barClasses.label}`]: { fill: '#fff', fontWeight: 600 },
          }}
        />
      )}
    </WidgetCard>
  );
}
