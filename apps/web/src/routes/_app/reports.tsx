import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app/page-header";
import { RoleGate } from "@/components/app/role-gate";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/app/stat-card";
import { reportsService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/reports")({
  head: pageHead("Reports", "Operational and financial reporting."),
  component: () => (
    <RoleGate permission="reports">
      <Page />
    </RoleGate>
  ),
});
const tip = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
};

function exportOccupancy(
  rows: Array<{
    date: string;
    occupied_rooms: number;
    operational_rooms: number;
    occupancy_rate: number;
    room_revenue: number;
  }>,
  message: string,
) {
  if (!rows.length) {
    toast.error(message);
    return;
  }
  const csv = [
    "Date,Occupied Rooms,Operational Rooms,Occupancy Rate,Room Revenue",
    ...rows.map((row) =>
      [
        row.date,
        row.occupied_rooms,
        row.operational_rooms,
        row.occupancy_rate,
        row.room_revenue,
      ].join(","),
    ),
  ].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "hotelix-occupancy-report.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

function Page() {
  const { user } = useSession();
  const { lang, t, tx } = useI18n();
  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: queryKeys.reportsOverview.forHotel(user?.hotelId),
    queryFn: () => reportsService.overview(),
  });
  const { data: occupancy = [], isLoading: occupancyLoading } = useQuery({
    queryKey: queryKeys.reportsOccupancy.forHotel(user?.hotelId),
    queryFn: () => reportsService.occupancy(),
  });
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow={t("analytics")}
          title="Reports"
          description={t("reportsDescription")}
          actions={
            <Button
              variant="outline"
              onClick={() => exportOccupancy(occupancy, tx("noOccupancyData"))}
            >
              <FileDown className="h-4 w-4" />
              {t("exportOccupancyCsv")}
            </Button>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            accent
            label={t("incomeThisMonth")}
            value={money(Number(overview?.total_income ?? 0))}
            hint={`${overview?.date_from ?? ""} to ${overview?.date_to ?? ""}`}
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("expensesThisMonth")}
            value={money(Number(overview?.total_expenses ?? 0))}
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("netProfit")}
            value={money(Number(overview?.net_profit ?? 0))}
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("lowStockItems")}
            value={String(overview?.low_stock_items ?? 0)}
            hint={`${overview?.inventory_items ?? 0} active inventory items`}
            icon={FileDown}
            loading={overviewLoading}
          />
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Panel title={t("dailyRoomRevenue")}>
            <div className="h-64 p-4">
              {occupancyLoading ? (
                <Skeleton className="h-full" />
              ) : (
                <ResponsiveContainer>
                  <AreaChart
                    data={occupancy.map((row) => ({ ...row, label: shortDate(row.date) }))}
                  >
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={54}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
                    />
                    <Tooltip contentStyle={tip} formatter={(value: number) => money(value)} />
                    <Area
                      dataKey="room_revenue"
                      stroke="var(--chart-2)"
                      fill="var(--chart-2)"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>
          <Panel title={t("dailyOccupancy")}>
            <div className="h-64 p-4">
              {occupancyLoading ? (
                <Skeleton className="h-full" />
              ) : (
                <ResponsiveContainer>
                  <LineChart
                    data={occupancy.map((row) => ({ ...row, label: shortDate(row.date) }))}
                  >
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickLine={false}
                      axisLine={false}
                      width={38}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) => `${value}%`}
                    />
                    <Tooltip contentStyle={tip} formatter={(value: number) => `${value}%`} />
                    <Line
                      dataKey="occupancy_rate"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      dot={{ r: 2.5, fill: "var(--chart-1)" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </Panel>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label={t("reservations")}
            value={String(overview?.total_reservations ?? 0)}
            hint="Selected reporting period"
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("arrivals")}
            value={String(overview?.arrivals_count ?? 0)}
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("departures")}
            value={String(overview?.departures_count ?? 0)}
            icon={FileDown}
            loading={overviewLoading}
          />
          <StatCard
            label={t("activeGuests")}
            value={String(overview?.active_guests ?? 0)}
            icon={FileDown}
            loading={overviewLoading}
          />
        </div>
      </>
    </LocalizedTree>
  );
}
