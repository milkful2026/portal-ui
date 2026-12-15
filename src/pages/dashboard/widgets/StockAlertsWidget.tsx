import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import { CHART_CONTEXT, CHART_DATA } from '../chartColors';
import { useProductNames, useStockAlerts } from '../hooks';
import WidgetCard, { StatRow } from './WidgetCard';

/** How many products the chart shows; the rest are counted below it. */
const SHOWN = 6;

/** Longest name the axis prints before cutting it short (the tooltip and
 * the table view always show it whole). */
const AXIS_NAME_MAX = 18;

function shorten(name: string): string {
  return name.length > AXIS_NAME_MAX ? `${name.slice(0, AXIS_NAME_MAX - 1).trimEnd()}…` : name;
}

/** Products that are out of stock or below their low-stock level: each
 * one's available stock beside that level. Clicking a product opens it. */
export default function StockAlertsWidget() {
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useStockAlerts();
  const alerts = data?.alerts ?? [];
  const shown = alerts.slice(0, SHOWN);
  const out = alerts.filter((a) => a.kind === 'OUT').length;
  const low = alerts.length - out;
  // Catalog names; a product whose name hasn't loaded (or isn't in the
  // catalog) shows its id.
  const names = useProductNames(alerts.map((a) => a.item.productId));
  const nameOf = (productId: string) => names[productId] ?? productId;

  return (
    <WidgetCard
      title="Stock alerts"
      subtitle="Available stock vs. low-stock level · click a product to open it"
      icon={<Inventory2Icon />}
      to="/inventory"
      linkLabel="Open inventory"
      isPending={isPending}
      isError={isError}
      onRetry={() => void refetch()}
      table={
        alerts.length > 0 && (
          <>
            {alerts.map(({ item, kind }) => (
              <StatRow
                key={item.productId}
                label={nameOf(item.productId)}
                value={kind === 'OUT' ? 'Out of stock' : `${item.available} of ${item.lowStockThreshold}`}
                to={`/inventory/${item.productId}`}
                tone={kind === 'OUT' ? 'error' : 'warning'}
              />
            ))}
          </>
        )
      }
    >
      {data && (
        <>
          <Typography variant="body1" sx={{ mb: 1 }}>
            <Typography component="span" sx={{ fontWeight: 600, color: out ? 'error.main' : 'text.primary' }}>
              {out} out of stock
            </Typography>
            {' · '}
            <Typography component="span" sx={{ fontWeight: 600, color: low ? 'warning.main' : 'text.primary' }}>
              {low} running low
            </Typography>
          </Typography>
          {alerts.length === 0 ? (
            <Alert severity="success">Every product is above its low-stock level.</Alert>
          ) : (
            <BarChart
              layout="horizontal"
              height={shown.length * 48 + 72}
              margin={{ left: 0, right: 16, top: 8, bottom: 0 }}
              borderRadius={4}
              grid={{ vertical: true }}
              yAxis={[
                {
                  scaleType: 'band',
                  // Ids, not names, as the band keys: two products may share a name.
                  data: shown.map((a) => a.item.productId),
                  valueFormatter: (id: string, context) =>
                    context.location === 'tick' ? shorten(nameOf(id)) : nameOf(id),
                  width: 128,
                  disableTicks: true,
                },
              ]}
              xAxis={[{ tickMinStep: 1, disableLine: true }]}
              series={[
                {
                  data: shown.map((a) => a.item.available),
                  label: 'Available',
                  color: CHART_DATA,
                  valueFormatter: (v) => (v ? `${v} available` : 'Out of stock'),
                },
                {
                  data: shown.map((a) => a.item.lowStockThreshold),
                  label: 'Low-stock level',
                  color: CHART_CONTEXT,
                },
              ]}
              slotProps={{ legend: { position: { vertical: 'bottom', horizontal: 'center' } } }}
              onItemClick={(_, item) => navigate(`/inventory/${shown[item.dataIndex].item.productId}`)}
              sx={{ [`& .${barClasses.element}`]: { cursor: 'pointer' } }}
            />
          )}
          {alerts.length > SHOWN && (
            <Typography variant="caption" color="text.secondary" component="p">
              and {alerts.length - SHOWN} more: show as table to see them all
            </Typography>
          )}
          {data.total > data.checked && (
            <Typography variant="caption" color="text.secondary" component="p">
              Checked the first {data.checked} of {data.total} products.
            </Typography>
          )}
        </>
      )}
    </WidgetCard>
  );
}
