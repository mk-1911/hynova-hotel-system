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
import { CalendarRange, FileDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app/page-header";
import { RoleGate } from "@/components/app/role-gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/app/stat-card";
import { DataTable, type Column } from "@/components/app/data-table";
import { reportsService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";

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
  fontFamily: "var(--font-numbers)",
};

const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthStart = () => {
  const now = new Date();
  return isoDay(new Date(now.getFullYear(), now.getMonth(), 1));
};

function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number>>) {
  const escape = (value: string | number) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const csv = [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

type GuestRow = {
  customer_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  nationality: string | null;
  stay_count: number;
  total_nights: number;
  total_spend: number;
  last_stay: string | null;
};
type StockRow = {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  quantity: number;
  minimum_quantity: number;
  unit_cost: number;
  stock_value: number;
  is_low_stock: boolean;
  shortage: number;
};

const guestColumns: Column<GuestRow>[] = [
  {
    key: "name",
    header: "Guest",
    sort: (g) => g.full_name,
    cell: (g) => (
      <div>
        <p className="font-medium">{g.full_name}</p>
        <p className="text-xs text-muted-foreground">
          {g.phone || g.email || g.nationality || "—"}
        </p>
      </div>
    ),
  },
  {
    key: "stays",
    header: "Stays",
    align: "end",
    sort: (g) => g.stay_count,
    cell: (g) => g.stay_count,
  },
  {
    key: "nights",
    header: "Nights",
    align: "end",
    sort: (g) => g.total_nights,
    cell: (g) => g.total_nights,
  },
  {
    key: "spend",
    header: "Spend",
    align: "end",
    sort: (g) => g.total_spend,
    cell: (g) => money(Number(g.total_spend)),
  },
  {
    key: "last",
    header: "Last stay",
    sort: (g) => g.last_stay ?? "",
    cell: (g) => (g.last_stay ? shortDate(String(g.last_stay)) : "—"),
  },
];

const stockColumns: Column<StockRow>[] = [
  {
    key: "name",
    header: "Item",
    sort: (s) => s.name,
    cell: (s) => (
      <div>
        <p className="font-medium">{s.name}</p>
        <p className="text-xs text-muted-foreground">{s.sku || "No SKU"}</p>
      </div>
    ),
  },
  {
    key: "qty",
    header: "On hand",
    align: "end",
    sort: (s) => Number(s.quantity),
    cell: (s) => `${Number(s.quantity)} ${s.unit}`,
  },
  {
    key: "min",
    header: "Minimum",
    align: "end",
    sort: (s) => Number(s.minimum_quantity),
    cell: (s) => Number(s.minimum_quantity),
  },
  {
    key: "value",
    header: "Stock value",
    align: "end",
    sort: (s) => Number(s.stock_value),
    cell: (s) => money(Number(s.stock_value)),
  },
  {
    key: "flag",
    header: "Alert",
    cell: (s) =>
      s.is_low_stock ? (
        <span className="text-xs font-medium text-destructive">
          Short by {Number(s.shortage)} {s.unit}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">In stock</span>
      ),
  },
];

function Page() {
  const { user } = useSession();
  const [dateFrom, setDateFrom] = useState(monthStart());
  const [dateTo, setDateTo] = useState(isoDay(new Date()));
  const range = [user?.hotelId, dateFrom, dateTo] as const;
  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ["reports-overview", ...range],
    queryFn: () => reportsService.overview(dateFrom, dateTo),
  });
  const { data: occupancy = [], isLoading: occupancyLoading } = useQuery({
    queryKey: ["reports-occupancy", ...range],
    queryFn: () => reportsService.occupancy(dateFrom, dateTo),
  });
  const { data: guests = [], isLoading: guestsLoading } = useQuery({
    queryKey: ["reports-guests", ...range],
    queryFn: () => reportsService.guests(dateFrom, dateTo),
  });
  const { data: stock = [], isLoading: stockLoading } = useQuery({
    queryKey: ["reports-inventory", user?.hotelId],
    queryFn: reportsService.inventory,
  });

  const exportOccupancy = () => {
    if (!occupancy.length) {
      toast.error("There is no occupancy data to export for this period");
      return;
    }
    downloadCsv(
      "hotelix-occupancy-report.csv",
      ["Date", "Occupied Rooms", "Operational Rooms", "Occupancy Rate", "Room Revenue"],
      occupancy.map((row) => [
        row.date,
        row.occupied_rooms,
        row.operational_rooms,
        row.occupancy_rate,
        row.room_revenue,
      ]),
    );
  };
  const exportGuests = () => {
    if (!guests.length) {
      toast.error("There is no guest activity to export for this period");
      return;
    }
    downloadCsv(
      "hotelix-guest-report.csv",
      ["Guest", "Phone", "Email", "Nationality", "Stays", "Nights", "Spend", "Last Stay"],
      guests.map((guest) => [
        guest.full_name,
        guest.phone ?? "",
        guest.email ?? "",
        guest.nationality ?? "",
        guest.stay_count,
        guest.total_nights,
        guest.total_spend,
        guest.last_stay ?? "",
      ]),
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        description="Live operational and financial figures from the selected property."
        actions={
          <>
            <Button variant="outline" onClick={exportOccupancy}>
              <FileDown className="h-4 w-4" />
              Occupancy CSV
            </Button>
            <Button variant="outline" onClick={exportGuests}>
              <FileDown className="h-4 w-4" />
              Guests CSV
            </Button>
          </>
        }
      />
      <Panel className="mb-6">
        <div className="flex flex-wrap items-end gap-3 p-5">
          <span className="flex items-center gap-2 text-sm font-medium">
            <CalendarRange className="h-4 w-4 text-gold" />
            Reporting period
          </span>
          <div className="space-y-1">
            <Label htmlFor="report-from" className="text-xs">
              From
            </Label>
            <Input
              id="report-from"
              type="date"
              value={dateFrom}
              max={dateTo}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-to" className="text-xs">
              To
            </Label>
            <Input
              id="report-to"
              type="date"
              value={dateTo}
              min={dateFrom}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9"
            />
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDateFrom(monthStart());
              setDateTo(isoDay(new Date()));
            }}
          >
            This month
          </Button>
        </div>
      </Panel>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          accent
          label="Income"
          value={money(Number(overview?.total_income ?? 0))}
          hint={`${shortDate(String(overview?.date_from ?? dateFrom))} – ${shortDate(String(overview?.date_to ?? dateTo))}`}
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Expenses"
          value={money(Number(overview?.total_expenses ?? 0))}
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Net profit"
          value={money(Number(overview?.net_profit ?? 0))}
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Low-stock items"
          value={String(overview?.low_stock_items ?? 0)}
          hint={`${overview?.inventory_items ?? 0} active inventory items`}
          icon={FileDown}
          loading={overviewLoading}
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Daily room revenue">
          <div className="h-64 p-4">
            {occupancyLoading ? (
              <Skeleton className="h-full" />
            ) : (
              <ResponsiveContainer>
                <AreaChart data={occupancy.map((row) => ({ ...row, label: shortDate(row.date) }))}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{
                      fill: "var(--muted-foreground)",
                      fontSize: 11,
                      fontFamily: "var(--font-numbers)",
                    }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tick={{
                      fill: "var(--muted-foreground)",
                      fontSize: 11,
                      fontFamily: "var(--font-numbers)",
                    }}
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
        <Panel title="Daily occupancy">
          <div className="h-64 p-4">
            {occupancyLoading ? (
              <Skeleton className="h-full" />
            ) : (
              <ResponsiveContainer>
                <LineChart data={occupancy.map((row) => ({ ...row, label: shortDate(row.date) }))}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{
                      fill: "var(--muted-foreground)",
                      fontSize: 11,
                      fontFamily: "var(--font-numbers)",
                    }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    width={38}
                    tick={{
                      fill: "var(--muted-foreground)",
                      fontSize: 11,
                      fontFamily: "var(--font-numbers)",
                    }}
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
          label="Reservations"
          value={String(overview?.total_reservations ?? 0)}
          hint="Selected reporting period"
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Arrivals"
          value={String(overview?.arrivals_count ?? 0)}
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Departures"
          value={String(overview?.departures_count ?? 0)}
          icon={FileDown}
          loading={overviewLoading}
        />
        <StatCard
          label="Active guests"
          value={String(overview?.active_guests ?? 0)}
          icon={FileDown}
          loading={overviewLoading}
        />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Top guests by spend">
          <DataTable
            rows={guests}
            loading={guestsLoading}
            columns={guestColumns}
            rowKey={(g) => g.customer_id}
            searchText={(g) => `${g.full_name} ${g.phone ?? ""} ${g.email ?? ""}`}
            searchPlaceholder="Search guests…"
            pageSize={5}
            emptyTitle="No guest activity in this period"
            mobileCard={(g) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{g.full_name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-numbers">
                    {`${g.stay_count} stays · ${money(Number(g.total_spend))}`}
                  </span>
                </p>
              </div>
            )}
          />
        </Panel>
        <Panel title="Inventory valuation">
          <DataTable
            rows={stock}
            loading={stockLoading}
            columns={stockColumns}
            rowKey={(s) => s.id}
            searchText={(s) => `${s.name} ${s.sku ?? ""}`}
            searchPlaceholder="Search items…"
            pageSize={5}
            emptyTitle="No active inventory items"
            mobileCard={(s) => (
              <div className="min-w-0">
                <p className="truncate font-medium">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-numbers">
                    {`${Number(s.quantity)} ${s.unit} · ${money(Number(s.stock_value))}`}
                  </span>
                </p>
              </div>
            )}
          />
        </Panel>
      </div>
    </>
  );
}
