import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Search as SearchIcon,
  User,
  CalendarCheck,
  BedDouble,
  Compass,
  Wallet,
} from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { searchService } from "@/services/api";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_app/search")({
  head: pageHead("Search", "Search guests, reservations, rooms and tours."),
  component: Page,
});
const icons = {
  guest: User,
  reservation: CalendarCheck,
  room: BedDouble,
  tour: Compass,
  finance: Wallet,
};

function Page() {
  const [q, setQ] = useState("");
  const { user } = useSession();
  const { tx } = useI18n();
  const { data = [], isFetching } = useQuery({
    queryKey: ["search", user?.hotelId, q],
    queryFn: () => searchService.search(q),
    enabled: q.trim().length > 0,
  });
  return (
    <>
      <PageHeader
        eyebrow="Everywhere"
        title="Search"
        description="Find any guest, reservation, room or tour."
      />
      <div className="relative mb-6">
        <SearchIcon className="absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Try “Laurent”, “HX-2481” or “Suite”"
          className="h-14 ps-12 text-base"
        />
      </div>
      <Panel>
        {!q ? (
          <EmptyState
            icon={SearchIcon}
            title="Start typing to search"
            body="Results update as you type. Press ⌘K anywhere for quick search."
          />
        ) : isFetching ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={SearchIcon}
            title={`No results for “${q}”`}
            body="Check the spelling or try a reservation code."
          />
        ) : (
          <ul className="divide-y">
            {data.map((r) => {
              const I = icons[r.kind];
              return (
                <li key={`${r.kind}-${r.id}`}>
                  <Link to={r.to} className="flex items-center gap-4 px-5 py-3.5 hover:bg-muted/40">
                    <I className="h-4 w-4 text-gold" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.title}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {r.subtitle}
                      </span>
                    </span>
                    <span className="text-xs capitalize text-muted-foreground">{tx(r.kind)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </>
  );
}
