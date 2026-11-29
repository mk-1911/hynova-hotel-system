import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import { useQuery } from "@tanstack/react-query";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { NewReservationDialog } from "@/components/app/new-reservation-dialog";
import { EditReservationDialog } from "@/components/app/manage-dialogs";
import { reservationService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { Reservation } from "@/services/types";

export const Route = createFileRoute("/_app/reservations")({
  head: pageHead("Reservations", "All bookings across channels."),
  component: () => (
    <RoleGate permission="reservations">
      <Page />
    </RoleGate>
  ),
});

const columns: Column<Reservation>[] = [
  {
    key: "code",
    header: "Booking",
    sort: (r) => r.code,
    cell: (r) => (
      <div>
        <p className="font-medium">{r.code}</p>
        <p className="text-xs text-muted-foreground">{r.source}</p>
      </div>
    ),
  },
  {
    key: "guest",
    header: "Guest",
    sort: (r) => r.guestName,
    cell: (r) => <span className="font-medium">{r.guestName}</span>,
  },
  {
    key: "room",
    header: "Room",
    sort: (r) => r.roomNumber,
    cell: (r) => (
      <div>
        <p>{r.roomNumber}</p>
        <p className="text-xs text-muted-foreground">{r.roomType}</p>
      </div>
    ),
  },
  {
    key: "dates",
    header: "Stay",
    sort: (r) => r.checkIn,
    cell: (r) => (
      <div>
        <p>
          {shortDate(r.checkIn)} – {shortDate(r.checkOut)}
        </p>
        <p className="text-xs text-muted-foreground">{`${r.nights} nights · ${r.adults} adults`}</p>
      </div>
    ),
  },
  {
    key: "total",
    header: "Total",
    align: "end",
    sort: (r) => r.total,
    cell: (r) => <span className="font-numbers font-medium">{money(r.total)}</span>,
  },
  {
    key: "status",
    header: "Status",
    sort: (r) => r.status,
    cell: (r) => <StatusBadge status={r.status} />,
  },
  {
    key: "actions",
    header: "Manage",
    cell: (r) => <ReservationActions reservation={r} />,
  },
];

/** Confirm, cancel and no-show actions. Every action calls the guarded backend endpoint. */
function ReservationActions({ reservation }: { reservation: Reservation }) {
  const { user } = useSession();
  const query = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"cancel" | "no_show" | null>(null);
  const codes = user?.permissionCodes ?? [];
  const canUpdate = codes.includes("reservations.update");
  const canCancel = codes.includes("reservations.cancel");
  const canCheckIn = codes.includes("reservations.check_in");
  const canCheckOut = codes.includes("reservations.check_out");
  // Checked-in stays stay actionable so the front desk can check the guest out here.
  const open = ["pending", "confirmed", "checked_in"].includes(reservation.status);
  const cancellable = ["pending", "confirmed"].includes(reservation.status);
  const run = async (action: string, call: () => Promise<unknown>, message: string) => {
    setBusy(action);
    try {
      await call();
      await Promise.all([
        query.invalidateQueries({ queryKey: ["reservations"] }),
        query.invalidateQueries({ queryKey: ["dashboard"] }),
        query.invalidateQueries({ queryKey: ["rooms"] }),
      ]);
      toast.success(message);
      setConfirming(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the reservation");
    } finally {
      setBusy(null);
    }
  };
  if (!open) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reservation.status === "pending" && canUpdate && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() =>
            void run(
              "confirm",
              () => reservationService.confirm(reservation.id),
              "Reservation confirmed",
            )
          }
        >
          Confirm
        </Button>
      )}
      {reservation.status === "confirmed" && canCheckIn && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() =>
            void run("in", () => reservationService.checkIn(reservation.id), "Guest checked in")
          }
        >
          Check in
        </Button>
      )}
      {reservation.status === "checked_in" && canCheckOut && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy !== null}
          onClick={() =>
            void run("out", () => reservationService.checkOut(reservation.id), "Guest checked out")
          }
        >
          Check out
        </Button>
      )}
      {canCancel && cancellable && (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => setConfirming(confirming === "cancel" ? null : "cancel")}
        >
          Cancel
        </Button>
      )}
      {canUpdate && cancellable && <EditReservationDialog reservation={reservation} />}
      {canUpdate && reservation.status === "confirmed" && (
        <Button
          size="sm"
          variant="ghost"
          disabled={busy !== null}
          onClick={() => setConfirming(confirming === "no_show" ? null : "no_show")}
        >
          No show
        </Button>
      )}
      {confirming === "cancel" && (
        <span className="flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs">
          Cancel this booking?
          <Button
            size="sm"
            variant="destructive"
            disabled={busy !== null}
            onClick={() =>
              void run(
                "cancel",
                () => reservationService.cancel(reservation.id),
                "Reservation cancelled",
              )
            }
          >
            Yes
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
            No
          </Button>
        </span>
      )}
      {confirming === "no_show" && (
        <span className="flex items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs">
          Mark as no show?
          <Button
            size="sm"
            variant="destructive"
            disabled={busy !== null}
            onClick={() =>
              void run(
                "no_show",
                () => reservationService.noShow(reservation.id),
                "Reservation marked as no show",
              )
            }
          >
            Yes
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
            No
          </Button>
        </span>
      )}
    </div>
  );
}
const statusOptions = [
  "confirmed",
  "pending",
  "checked_in",
  "checked_out",
  "cancelled",
  "no_show",
].map((s) => ({ value: s, label: s.replace("_", " ") }));

function Page() {
  const { user } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ["reservations", user?.hotelId],
    queryFn: reservationService.list,
  });
  return (
    <>
      <PageHeader
        eyebrow="Bookings"
        title="Reservations"
        description="Search, filter and manage every booking across direct and OTA channels."
        actions={
          user && hasPermissionCode(user, "reservations.create") ? (
            <NewReservationDialog />
          ) : undefined
        }
      />
      <DataTable
        rows={data}
        loading={isLoading}
        columns={columns}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.code} ${r.guestName} ${r.roomNumber}`}
        searchPlaceholder="Search by code, guest or room…"
        filters={[
          { key: "status", label: "Status", options: statusOptions, get: (r) => r.status },
          {
            key: "source",
            label: "Channel",
            options: ["Direct", "Booking.com", "Expedia", "Corporate", "Phone", "Agency"].map(
              (s) => ({ value: s, label: s }),
            ),
            get: (r) => r.source,
          },
        ]}
        mobileCard={(r) => (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.guestName}</p>
              <p className="text-xs text-muted-foreground">
                {r.code} · Room {r.roomNumber}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {shortDate(r.checkIn)} – {shortDate(r.checkOut)}
              </p>
            </div>
            <div className="text-end">
              <StatusBadge status={r.status} />
              <p className="mt-2 font-numbers text-sm font-medium">{money(r.total)}</p>
            </div>
          </div>
        )}
      />
    </>
  );
}
