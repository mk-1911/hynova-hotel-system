import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, LogIn, LogOut, CheckCircle2, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader, Panel } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { StatusBadge } from "@/components/app/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { reservationService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import type { Reservation } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/check-in")({
  head: pageHead("Check-in / out", "Process arrivals and departures."),
  component: () => (
    <RoleGate permission="reservations">
      <Page />
    </RoleGate>
  ),
});

function Page() {
  const { user } = useSession();
  const { lang } = useI18n();
  const { data = [], isLoading } = useQuery({
    queryKey: queryKeys.reservations.forHotel(user?.hotelId),
    queryFn: () => reservationService.list(),
  });
  const queryClient = useQueryClient();
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const arrivals = data.filter((r) => r.checkIn === today && r.status === "confirmed");
  const departures = data.filter((r) => r.checkOut === today && r.status === "checked_in");
  const act = async (r: Reservation, kind: "in" | "out") => {
    setBusy(r.id);
    try {
      if (kind === "in") await reservationService.checkIn(r.id);
      else await reservationService.checkOut(r.id);
      setDone((d) => [...d, r.id]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.reservations.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.rooms.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(
        kind === "in"
          ? `${r.guestName} checked in`
          : `${r.guestName} checked out. Room status moved to cleaning.`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not process the reservation");
    } finally {
      setBusy(null);
    }
  };
  const List = ({ rows, kind }: { rows: Reservation[]; kind: "in" | "out" }) => (
    <Panel>
      {isLoading ? (
        <div className="space-y-2 p-5">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PartyPopper}
          title="All clear"
          body={kind === "in" ? "No arrivals left to process today." : "No departures left today."}
        />
      ) : (
        <ul className="divide-y">
          {rows.map((r) => {
            const isDone = done.includes(r.id);
            return (
              <li
                key={r.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-5 sm:grid-cols-[64px_minmax(0,1fr)_160px_auto]"
              >
                <span className="hidden h-14 w-16 place-items-center rounded-lg bg-secondary font-display text-2xl font-semibold sm:grid">
                  {r.roomNumber}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.guestName}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {r.code} · {r.roomType} · {r.adults} adults
                  </p>
                </div>
                <div className="hidden text-sm sm:block">
                  <p>
                    {shortDate(r.checkIn)} – {shortDate(r.checkOut)}
                  </p>
                  <p className="text-muted-foreground">{money(r.total)}</p>
                </div>
                {isDone ? (
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
                    <CheckCircle2 className="h-4 w-4" />
                    Done
                  </span>
                ) : user &&
                  hasPermissionCode(
                    user,
                    kind === "in" ? "reservations.check_in" : "reservations.check_out",
                  ) ? (
                  <Button
                    onClick={() => act(r, kind)}
                    disabled={busy === r.id}
                    variant={kind === "in" ? "default" : "outline"}
                  >
                    {busy === r.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : kind === "in" ? (
                      <LogIn className="h-4 w-4" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                    {kind === "in" ? "Check in" : "Check out"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">Permission required</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Front office"
          title="Check-in & check-out"
          description="Process today's arrivals and departures in a single flow."
        />
        <Tabs defaultValue="in">
          <TabsList className="mb-4">
            <TabsTrigger value="in">
              Arrivals <StatusBadge status="confirmed" label={String(arrivals.length)} />
            </TabsTrigger>
            <TabsTrigger value="out">
              Departures <StatusBadge status="checked_in" label={String(departures.length)} />
            </TabsTrigger>
          </TabsList>
          <TabsContent value="in">
            <List rows={arrivals} kind="in" />
          </TabsContent>
          <TabsContent value="out">
            <List rows={departures} kind="out" />
          </TabsContent>
        </Tabs>
      </>
    </LocalizedTree>
  );
}
