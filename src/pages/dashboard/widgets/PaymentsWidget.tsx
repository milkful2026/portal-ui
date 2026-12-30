import { useNavigate } from "react-router-dom";
import Typography from "@mui/material/Typography";
import { BarChart, barClasses } from "@mui/x-charts/BarChart";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import { formatPaise } from "../../../utils/money";
import { CHART_DATA } from "../chartColors";
import { PAYMENT_PERIOD_DAYS, usePaymentSummary } from "../hooks";
import WidgetCard, { StatRow } from "./WidgetCard";

function paymentsUrl(params: Record<string, string>) {
  return `/transactions?${new URLSearchParams({ tab: "payments", ...params }).toString()}`;
}

/** "Mon 14" from YYYY-MM-DD. */
function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
  });
}

/** ₹ amounts on the axis, shortened: ₹950, ₹1.2K, ₹3.4L. */
const RUPEES_SHORT = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Money collected through wallet recharges: a column per day for the last
 * week. Clicking a day opens that day's confirmed recharges. */
export default function PaymentsWidget({ today }: { today: string }) {
  const navigate = useNavigate();
  const { totals, failedToday, from, isPending, isError, refetch } =
    usePaymentSummary(today);
  const failed = failedToday ?? 0;
  const daily = totals?.daily ?? [];

  return (
    <WidgetCard
      title="Recharge"
      subtitle={`Confirmed wallet recharges, last ${PAYMENT_PERIOD_DAYS} days · click a day to open it`}
      icon={<AccountBalanceWalletIcon />}
      to={paymentsUrl({ from: today, to: today })}
      linkLabel="View today's recharges"
      isPending={isPending}
      isError={isError}
      onRetry={refetch}
      table={
        <>
          {[...daily].reverse().map((d) => (
            <StatRow
              key={d.day}
              label={`${dayLabel(d.day)} · ${d.count} ${d.count === 1 ? "recharge" : "recharges"}`}
              value={formatPaise(d.paise)}
              to={paymentsUrl({ status: "CONFIRMED", from: d.day, to: d.day })}
            />
          ))}
          <StatRow
            label="Failed today"
            value={failed}
            to={paymentsUrl({ status: "FAILED", from: today, to: today })}
            tone={failed > 0 ? "error" : undefined}
          />
        </>
      }
    >
      {totals && (
        <>
          <Typography variant="h3" component="p" sx={{ fontWeight: 600 }}>
            {formatPaise(totals.todayPaise)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            today · {totals.complete ? "" : "over "}
            {formatPaise(totals.periodPaise)} in {PAYMENT_PERIOD_DAYS} days
          </Typography>
          {totals.periodCount === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ my: 3 }}>
              No confirmed recharges in the last {PAYMENT_PERIOD_DAYS} days.
            </Typography>
          ) : (
            <BarChart
              height={200}
              margin={{ left: 0, right: 8, top: 16, bottom: 0 }}
              borderRadius={4}
              hideLegend
              grid={{ horizontal: true }}
              xAxis={[
                {
                  scaleType: "band",
                  data: daily.map((d) => dayLabel(d.day)),
                  disableTicks: true,
                },
              ]}
              yAxis={[
                {
                  width: 56,
                  disableLine: true,
                  disableTicks: true,
                  valueFormatter: (v: number) => RUPEES_SHORT.format(v),
                },
              ]}
              series={[
                {
                  data: daily.map((d) => d.paise / 100),
                  label: "Collected",
                  color: CHART_DATA,
                  valueFormatter: (_, { dataIndex }) => {
                    const d = daily[dataIndex];
                    return `${formatPaise(d.paise)} from ${d.count} ${d.count === 1 ? "recharge" : "recharges"}`;
                  },
                },
              ]}
              slotProps={{ tooltip: { trigger: "item" } }}
              onItemClick={(_, item) => {
                const day = daily[item.dataIndex].day;
                navigate(
                  paymentsUrl({ status: "CONFIRMED", from: day, to: day }),
                );
              }}
              sx={{ [`& .${barClasses.element}`]: { cursor: "pointer" } }}
            />
          )}
          <StatRow
            label="Failed today"
            value={failed}
            to={paymentsUrl({ status: "FAILED", from: today, to: today })}
            tone={failed > 0 ? "error" : undefined}
          />
          {!totals.complete && (
            <Typography variant="caption" color="text.secondary">
              Too many recharges to add up here from {from}. Open Transactions
              for the full list.
            </Typography>
          )}
        </>
      )}
    </WidgetCard>
  );
}
