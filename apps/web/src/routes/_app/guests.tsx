import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { RoleGate } from "@/components/app/role-gate";
import { PageHeader } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NewGuestDialog } from "@/components/app/create-dialogs";
import { useSession } from "@/lib/session";
import { guestService } from "@/services/api";
import { money, shortDate, initials } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { hasPermissionCode } from "@/lib/navigation";
import type { Guest } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/guests")({
  head: pageHead("Guests", "Guest profiles and stay history."),
  component: () => (
    <RoleGate permission="guests">
      <Page />
    </RoleGate>
  ),
});

const columns: Column<Guest>[] = [
  {
    key: "name",
    header: "Guest",
    sort: (g) => g.name,
    cell: (g) => (
      <div className="flex items-center gap-3">
        <Avatar className="h-9 w-9">
          <AvatarFallback className="bg-secondary text-xs">{initials(g.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-medium">
            {g.name}
            {g.vip && <Crown className="h-3.5 w-3.5 text-gold" />}
          </p>
          <p className="truncate text-xs text-muted-foreground">{g.email}</p>
        </div>
      </div>
    ),
  },
  {
    key: "phone",
    header: "Phone",
    cell: (g) => (
      <span dir="ltr" className="text-muted-foreground">
        {g.phone}
      </span>
    ),
  },
  { key: "country", header: "Country", sort: (g) => g.country, cell: (g) => g.country },
  { key: "stays", header: "Stays", align: "end", sort: (g) => g.stays, cell: (g) => g.stays },
  { key: "last", header: "Last stay", sort: (g) => g.lastStay, cell: (g) => shortDate(g.lastStay) },
  {
    key: "spend",
    header: "Booked value",
    align: "end",
    sort: (g) => g.spend,
    cell: (g) => <span className="font-medium">{money(g.spend)}</span>,
  },
  {
    key: "tier",
    header: "Tier",
    cell: (g) =>
      g.vip ? (
        <StatusBadge status="vip" label="VIP" />
      ) : (
        <span className="text-xs text-muted-foreground">Standard</span>
      ),
  },
];

function Page() {
  const { user } = useSession();
  const { lang } = useI18n();
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.guests.forHotel(user?.hotelId),
    queryFn: () => guestService.list(),
  });
  const countries = [...new Set((data ?? []).map((g) => g.country))].sort();
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Relationships"
          title="Guests"
          description="Profiles, preferences and lifetime value for every guest."
          actions={
            user && hasPermissionCode(user, "guests.create") ? <NewGuestDialog /> : undefined
          }
        />
        <DataTable
          rows={data}
          loading={isLoading}
          columns={columns}
          rowKey={(g) => g.id}
          searchText={(g) => `${g.name} ${g.email} ${g.phone}`}
          searchPlaceholder="Search name, email or phone…"
          filters={[
            {
              key: "tier",
              label: "Tier",
              options: [
                { value: "vip", label: "VIP" },
                { value: "standard", label: "Standard" },
              ],
              get: (g) => (g.vip ? "vip" : "standard"),
            },
            {
              key: "country",
              label: "Country",
              options: countries.map((c) => ({ value: c, label: c })),
              get: (g) => g.country,
            },
          ]}
          mobileCard={(g) => (
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              <Avatar className="h-10 w-10">
                <AvatarFallback className="bg-secondary text-xs">{initials(g.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{g.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {g.country} · {g.stays} stays
                </p>
              </div>
              {g.vip ? <StatusBadge status="vip" label="VIP" /> : <span />}
            </div>
          )}
        />
      </>
    </LocalizedTree>
  );
}
