import { queryKeys } from "@/services/query-keys";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BedDouble,
  CalendarCheck,
  DollarSign,
  Percent,
  PlaneLanding,
  PlaneTakeoff,
  UserCheck,
  Users,
  Plus,
  DoorOpen,
  Search,
} from "lucide-react";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader, Panel } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { dashboardService, reservationService, roomService } from "@/services/api";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import { useI18n } from "@/lib/i18n";
import { money, shortDate, initials } from "@/lib/format";
import { pageHead } from "@/lib/head";

import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/dashboard")({
  head: pageHead("Overview", "Hotel performance at a glance."),
  component: () => (
    <RoleGate permission="dashboard">
      <Dashboard />
    </RoleGate>
  ),
});

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--popover-foreground)",
};

function Dashboard() {
  const { user } = useSession();
  const { lang } = useI18n();

  return (
    <LocalizedTree lang={lang}>
      {user?.role === "manager" ? <ManagerDashboard /> : <ReceptionDashboard />}
    </LocalizedTree>
  );
}

function ManagerDashboard() {
  const { t, lang } = useI18n();
  const { user } = useSession();
  const { data: s, isLoading } = useQuery({
    queryKey: queryKeys.dashboard.forHotel(user?.hotelId),
    queryFn: () => dashboardService.summary(),
  });
  const { data: res, isLoading: rl } = useQuery({
    queryKey: queryKeys.reservations.forHotel(user?.hotelId),
    queryFn: () => reservationService.list(),
  });
  const { data: act } = useQuery({
    queryKey: queryKeys.activity.forHotel(user?.hotelId),
    queryFn: () => dashboardService.activity(),
  });
  const greeting =
    new Date().getHours() < 12
      ? t("goodMorning")
      : new Date().getHours() < 18
        ? t("goodAfternoon")
        : t("goodEvening");
  const revenueSeries = s?.revenueSeries ?? [];
  const occupancySeries = s?.occupancySeries ?? [];
  return (
    <>
      <PageHeader
        eyebrow="Overview · Today"
        title={`${greeting}, ${user?.name.split(" ")[0] ?? ""}`}
        description={`Here's how ${user?.hotelName ?? "your property"} is performing today.`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/reports">{t("reports")}</Link>
            </Button>
            {user && hasPermissionCode(user, "reservations.create") && (
              <Button asChild>
                <Link to="/reservations">
                  <Plus className="h-4 w-4" />
                  {t("newReservation")}
                </Link>
              </Button>
            )}
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          accent
          label={t("occupancy")}
          value={`${s?.occupancy ?? 0}%`}
          hint="Current rooms in use"
          icon={Percent}
          loading={isLoading}
        />
        <StatCard
          label={t("revenue")}
          value={money(s?.revenue ?? 0)}
          hint="Month to date"
          icon={DollarSign}
          loading={isLoading}
        />
        <StatCard
          label={t("reservations")}
          value={String(s?.reservations ?? 0)}
          hint="Upcoming bookings"
          icon={CalendarCheck}
          loading={isLoading}
        />
        <StatCard
          label={t("availableRooms")}
          value={`${s?.availableRooms ?? 0}/${s?.totalRooms ?? 0}`}
          hint="Operational rooms"
          icon={BedDouble}
          loading={isLoading}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel
          title="Daily room revenue"
          className="xl:col-span-2"
          action={<span className="text-xs text-muted-foreground">Recent days</span>}
        >
          <div className="h-72 p-4">
            {isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer>
                <AreaChart data={revenueSeries}>
                  <defs>
                    <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    tickFormatter={(v: number) => money(v)}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--chart-2)"
                    fill="url(#rev)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
        <Panel title="Today at a glance">
          <div className="grid grid-cols-2 gap-px bg-border">
            {[
              [t("arrivals"), s?.arrivals, PlaneLanding],
              [t("departures"), s?.departures, PlaneTakeoff],
              ["In house", s?.inHouse, Users],
              [t("pendingCheckIns"), s?.pendingCheckIns, UserCheck],
            ].map(([label, v, Icon]) => {
              const I = Icon as typeof Users;
              return (
                <div key={label as string} className="bg-card p-5">
                  <I className="h-4 w-4 text-gold" />
                  <p className="mt-3 font-display text-3xl font-semibold">
                    {isLoading ? "—" : String(v)}
                  </p>
                  <p className="text-xs text-muted-foreground">{label as string}</p>
                </div>
              );
            })}
          </div>
          <div className="p-5">
            <p className="mb-2 text-xs text-muted-foreground">Weekly occupancy</p>
            <div className="h-32">
              <ResponsiveContainer>
                <BarChart data={occupancySeries}>
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: "var(--muted)" }}
                    formatter={(v: number) => `${v}%`}
                  />
                  <Bar dataKey="occupancy" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel
          title={t("recentReservations")}
          className="xl:col-span-2"
          action={
            <Link
              to="/reservations"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {t("viewAll")}
            </Link>
          }
        >
          {rl ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-11" />
              ))}
            </div>
          ) : (
            <ul className="divide-y">
              {res?.slice(0, 6).map((r) => (
                <li
                  key={r.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_140px_110px_100px]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className="bg-secondary text-xs">
                        {initials(r.guestName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.guestName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.code} · {r.roomType}
                      </p>
                    </div>
                  </div>
                  <p dir="ltr" className="hidden text-sm text-muted-foreground sm:block">
                    {shortDate(r.checkIn)} – {shortDate(r.checkOut)}
                  </p>
                  <p className="hidden text-end text-sm font-medium tabular-nums sm:block">
                    {money(r.total)}
                  </p>
                  <div className="text-end">
                    <StatusBadge status={r.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("activity")}>
          <ol className="relative space-y-5 p-5 before:absolute before:inset-y-6 before:start-[27px] before:w-px before:bg-border">
            {act?.map((a) => (
              <li key={a.id} className="relative flex gap-3 ps-0">
                <span className="relative z-10 mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-gold bg-card ms-[1px]" />
                <div className="min-w-0 text-sm">
                  <p>
                    <span className="font-medium">{a.actor}</span>{" "}
                    <span className="text-muted-foreground">{a.action}</span>
                  </p>
                  <p className="truncate text-muted-foreground">{a.target}</p>
                  <p dir="ltr" className="text-xs text-muted-foreground/70 rtl:text-end">
                    {a.time}
                  </p>
                </div>
              </li>
            )) ?? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10" />)}
          </ol>
        </Panel>
      </div>
    </>
  );
}

function ReceptionDashboard() {
  const { t } = useI18n();
  const { user } = useSession();
  const { data: res = [], isLoading } = useQuery({
    queryKey: queryKeys.reservations.forHotel(user?.hotelId),
    queryFn: () => reservationService.list(),
  });
  const { data: rooms = [] } = useQuery({
    queryKey: queryKeys.rooms.forHotel(user?.hotelId),
    queryFn: () => roomService.list(),
  });
  const { data: s } = useQuery({
    queryKey: queryKeys.dashboard.forHotel(user?.hotelId),
    queryFn: () => dashboardService.summary(),
  });
  // "Today" comes from the backend (hotel-local calendar date), not the browser.
  const today = s?.asOfDate ?? "";
  const arrivals = res.filter((r) => r.checkIn === today && r.status === "confirmed");
  const departures = res.filter((r) => r.checkOut === today && r.status === "checked_in");
  const inHouse = res.filter((r) => r.status === "checked_in");
  const byStatus = (status: string) => rooms.filter((r) => r.status === status).length;
  return (
    <>
      <PageHeader
        eyebrow="Front office · Today"
        title={`${t("goodMorning")}, ${user?.name.split(" ")[0] ?? ""}`}
        description={`Your arrivals, departures and rooms at ${user?.hotelName ?? "your property"}.`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/check-in">
                <DoorOpen className="h-4 w-4" />
                {t("checkInOut")}
              </Link>
            </Button>
            {user && hasPermissionCode(user, "reservations.create") && (
              <Button asChild>
                <Link to="/reservations">
                  <Plus className="h-4 w-4" />
                  {t("newReservation")}
                </Link>
              </Button>
            )}
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          accent
          label={t("todaysArrivals")}
          value={String(arrivals.length)}
          hint="expected today"
          icon={PlaneLanding}
          loading={isLoading}
        />
        <StatCard
          label={t("todaysDepartures")}
          value={String(departures.length)}
          hint="expected today"
          icon={PlaneTakeoff}
          loading={isLoading}
        />
        <StatCard
          label={t("pendingCheckIns")}
          value={String(arrivals.length)}
          hint="awaiting arrival"
          icon={UserCheck}
          loading={isLoading}
        />
        <StatCard
          label={t("currentGuests")}
          value={String(inHouse.length)}
          hint="in house"
          icon={Users}
          loading={isLoading}
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ArrivalList
          title={t("todaysArrivals")}
          rows={arrivals}
          action="Check in"
          loading={isLoading}
        />
        <ArrivalList
          title={t("todaysDepartures")}
          rows={departures}
          action="Check out"
          loading={isLoading}
        />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel
          title="Room availability"
          className="lg:col-span-2"
          action={
            <Link
              to="/rooms"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {t("viewAll")}
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-5">
            {(["available", "occupied", "reserved", "cleaning", "maintenance"] as const).map(
              (s) => (
                <div key={s} className="rounded-lg border p-4">
                  <StatusBadge status={s} />
                  <p className="mt-3 font-display text-3xl font-semibold">{byStatus(s)}</p>
                </div>
              ),
            )}
          </div>
        </Panel>
        <Panel title="Quick actions">
          <div className="grid gap-2 p-5">
            {[
              ["New walk-in reservation", "/reservations", Plus],
              ["Check in a guest", "/check-in", DoorOpen],
              ["Find a guest", "/guests", Search],
              ["Room board", "/front-desk", BedDouble],
            ].map(([l, to, I]) => {
              const Icon = I as typeof Plus;
              return (
                <Button key={l as string} variant="outline" className="h-11 justify-start" asChild>
                  <Link to={to as string}>
                    <Icon className="h-4 w-4 text-gold" />
                    {l as string}
                  </Link>
                </Button>
              );
            })}
          </div>
        </Panel>
      </div>
    </>
  );
}

function ArrivalList({
  title,
  rows,
  action,
  loading,
}: {
  title: string;
  rows: { id: string; guestName: string; roomNumber: string; roomType: string; code: string }[];
  action: string;
  loading: boolean;
}) {
  return (
    <Panel
      title={title}
      action={<span className="text-xs text-muted-foreground">{rows.length} guests</span>}
    >
      {loading ? (
        <div className="space-y-2 p-5">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">Nothing scheduled.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li
              key={r.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-12 shrink-0 place-items-center rounded-md bg-secondary font-display text-lg font-semibold">
                  {r.roomNumber}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.guestName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.code} · {r.roomType}
                  </p>
                </div>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link to="/check-in">{action}</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
