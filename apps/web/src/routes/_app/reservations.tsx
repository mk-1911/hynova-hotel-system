import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import { useQuery } from "@tanstack/react-query";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { NewReservationDialog } from "@/components/app/new-reservation-dialog";
import { reservationService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { Reservation } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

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
        <p className="text-xs text-muted-foreground">
          {r.nights} nights · {r.adults} adults
        </p>
      </div>
    ),
  },
  {
    key: "total",
    header: "Total",
    align: "end",
    sort: (r) => r.total,
    cell: (r) => <span className="font-medium">{money(r.total)}</span>,
  },
  {
    key: "status",
    header: "Status",
    sort: (r) => r.status,
    cell: (r) => <StatusBadge status={r.status} />,
  },
];
const statusOptions = ["confirmed", "pending", "checked_in", "checked_out", "cancelled"].map(
  (s) => ({ value: s, label: s.replace("_", " ") }),
);

function Page() {
  const { user } = useSession();
  const { lang } = useI18n();
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.reservations.forHotel(user?.hotelId),
    queryFn: () => reservationService.list(),
  });
  return (
    <LocalizedTree lang={lang}>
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
                <p className="mt-2 text-sm font-medium">{money(r.total)}</p>
              </div>
            </div>
          )}
        />
      </>
    </LocalizedTree>
  );
}
