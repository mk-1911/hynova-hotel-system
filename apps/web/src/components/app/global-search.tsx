import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, User, CalendarCheck, BedDouble, Compass, Receipt } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { searchService } from "@/services/api";
import { useI18n } from "@/lib/i18n";
import type { SearchResult } from "@/services/types";

const icons = {
  guest: User,
  reservation: CalendarCheck,
  room: BedDouble,
  tour: Compass,
  finance: Receipt,
};
const groups: { kind: SearchResult["kind"]; label: string }[] = [
  { kind: "guest", label: "Guests" },
  { kind: "reservation", label: "Reservations" },
  { kind: "room", label: "Rooms" },
  { kind: "tour", label: "Tours" },
  { kind: "finance", label: "Finance" },
];

export function GlobalSearch() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [q]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const { data = [], isFetching } = useQuery({
    queryKey: ["search", debouncedQ],
    queryFn: () => searchService.search(debouncedQ),
    enabled: debouncedQ.length > 0,
  });

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground transition-colors hover:border-gold/50 hover:text-foreground"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="truncate">{t("searchPlaceholder")}</span>
        <kbd className="ms-auto hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium lg:inline">
          ⌘K
        </kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen} shouldFilter={false}>
        <CommandInput value={q} onValueChange={setQ} placeholder={t("searchPlaceholder")} />
        <CommandList>
          {debouncedQ && !isFetching && <CommandEmpty>No matches for "{debouncedQ}"</CommandEmpty>}
          {!q && (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              Try a guest name, reservation code, room number, tour or finance reference.
            </div>
          )}
          {isFetching && (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">Searching…</div>
          )}
          {!isFetching &&
            groups.map((g) => {
              const items = data.filter((d) => d.kind === g.kind);
              if (!items.length) return null;
              const Icon = icons[g.kind];
              return (
                <CommandGroup key={g.kind} heading={g.label}>
                  {items.map((it) => (
                    <CommandItem
                      key={it.id}
                      value={it.id}
                      onSelect={() => {
                        setOpen(false);
                        navigate({ to: it.to });
                      }}
                    >
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{it.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{it.subtitle}</p>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              );
            })}
        </CommandList>
      </CommandDialog>
    </>
  );
}
