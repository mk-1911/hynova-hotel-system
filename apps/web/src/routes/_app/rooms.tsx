import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { NewRoomDialog, RoomStatusDialog } from "@/components/app/create-dialogs";
import { useSession } from "@/lib/session";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { roomService } from "@/services/api";
import { money } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { hasPermissionCode } from "@/lib/navigation";
import type { Room } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/rooms")({
  head: pageHead("Rooms", "Room inventory and live status."),
  component: () => (
    <RoleGate permission="rooms">
      <Page />
    </RoleGate>
  ),
});

const columns: Column<Room>[] = [
  {
    key: "number",
    header: "Room",
    sort: (r) => r.number,
    cell: (r) => <span className="font-display text-lg font-semibold">{r.number}</span>,
  },
  { key: "floor", header: "Floor", sort: (r) => r.floor, cell: (r) => `Floor ${r.floor}` },
  { key: "type", header: "Type", sort: (r) => r.type, cell: (r) => r.type },
  {
    key: "guest",
    header: "Guest",
    cell: (r) => r.guestName ?? <span className="text-muted-foreground">—</span>,
  },
  { key: "rate", header: "Rate", align: "end", sort: (r) => r.rate, cell: (r) => money(r.rate) },
  {
    key: "status",
    header: "Status",
    sort: (r) => r.status,
    cell: (r) => <StatusBadge status={r.status} />,
  },
  {
    key: "manage",
    header: "Manage",
    cell: (r) => <RoomStatusDialog roomId={r.id} roomNumber={r.number} currentStatus={r.status} />,
  },
];

function Page() {
  const { user } = useSession();
  const { lang } = useI18n();
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.rooms.forHotel(user?.hotelId),
    queryFn: () => roomService.list(),
  });
  const types = [...new Set((data ?? []).map((r) => r.type))];
  const floors = [...new Set((data ?? []).map((r) => r.floor))].sort((a, b) => a - b);
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Property"
          title="Rooms"
          description="Every room, its type, rate and live operational status."
          actions={user && hasPermissionCode(user, "rooms.manage") ? <NewRoomDialog /> : undefined}
        />
        <DataTable
          rows={data}
          loading={isLoading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => `${r.number} ${r.type} ${r.guestName ?? ""}`}
          searchPlaceholder="Search room number, type or guest…"
          filters={[
            {
              key: "status",
              label: "Status",
              options: ["available", "occupied", "reserved", "cleaning", "maintenance"].map(
                (s) => ({ value: s, label: s }),
              ),
              get: (r) => r.status,
            },
            {
              key: "type",
              label: "Type",
              options: types.map((t) => ({ value: t, label: t })),
              get: (r) => r.type,
            },
            {
              key: "floor",
              label: "Floor",
              options: floors.map((f) => ({ value: String(f), label: `Floor ${f}` })),
              get: (r) => String(r.floor),
            },
          ]}
          mobileCard={(r) => (
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              <span className="font-display text-2xl font-semibold">{r.number}</span>
              <div className="min-w-0">
                <p className="truncate text-sm">{r.type}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.guestName ?? money(r.rate)}
                </p>
              </div>
              <StatusBadge status={r.status} />
            </div>
          )}
        />
      </>
    </LocalizedTree>
  );
}
