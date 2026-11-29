import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { NewReservationDialog } from "@/components/app/new-reservation-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { roomService } from "@/services/api";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import type { RoomStatus } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/front-desk")({
  head: pageHead("Front desk", "Live room board for the front office."),
  component: () => (
    <RoleGate permission="rooms">
      <Page />
    </RoleGate>
  ),
});

const tile: Record<RoomStatus, string> = {
  available: "border-success/30 bg-success/5",
  occupied: "border-primary/25 bg-primary/5",
  reserved: "border-gold/40 bg-accent/50",
  cleaning: "border-warning/30 bg-warning/10",
  maintenance: "border-destructive/30 bg-destructive/5",
};

function Page() {
  const { user } = useSession();
  const { lang } = useI18n();
  const { data = [], isLoading } = useQuery({
    queryKey: queryKeys.rooms.forHotel(user?.hotelId),
    queryFn: () => roomService.list(),
  });
  const [filter, setFilter] = useState<RoomStatus | "all">("all");
  const floors = [...new Set(data.map((room) => room.floor))].sort((a, b) => a - b);
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Live"
          title="Front desk"
          description="A real-time board of every room, grouped by floor."
          actions={
            user && hasPermissionCode(user, "reservations.create") ? (
              <NewReservationDialog />
            ) : undefined
          }
        />
        <div className="mb-6 flex flex-wrap gap-2">
          {(["all", "available", "occupied", "reserved", "cleaning", "maintenance"] as const).map(
            (s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm capitalize transition-colors",
                  filter === s
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card hover:border-gold/50",
                )}
              >
                {s}{" "}
                {s !== "all" && (
                  <span className="ms-1 opacity-60">
                    {data.filter((r) => r.status === s).length}
                  </span>
                )}
              </button>
            ),
          )}
        </div>
        <div className="space-y-6">
          {floors.map((f) => (
            <section key={f}>
              <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Floor {f}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-12">
                {isLoading
                  ? Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-24" />)
                  : data
                      .filter((r) => r.floor === f && (filter === "all" || r.status === filter))
                      .map((r) => (
                        <button
                          key={r.id}
                          className={cn(
                            "rounded-lg border p-3 text-start transition-all hover:-translate-y-0.5 hover:shadow-card",
                            tile[r.status],
                          )}
                        >
                          <p className="font-display text-2xl font-semibold">{r.number}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{r.type}</p>
                          <p className="mt-1.5 truncate text-xs">
                            {r.guestName ?? <StatusBadge status={r.status} />}
                          </p>
                        </button>
                      ))}
              </div>
            </section>
          ))}
        </div>
      </>
    </LocalizedTree>
  );
}
