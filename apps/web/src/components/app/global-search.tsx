import { queryKeys } from "@/services/query-keys";
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, CalendarCheck, Compass, Receipt, Search, User } from "lucide-react";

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
} satisfies Record<SearchResult["kind"], typeof User>;

export function GlobalSearch() {
  const { t, tx } = useI18n();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");

      if (isTyping || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") {
        return;
      }

      event.preventDefault();
      setOpen((previous) => !previous);
    };

    window.addEventListener("keydown", handleShortcut);

    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const {
    data = [],
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: queryKeys.search.forTerm(debouncedQuery),
    queryFn: () => searchService.search(debouncedQuery),
    enabled: open && debouncedQuery.length > 0,
    staleTime: 15_000,
    retry: 1,
  });

  const closeSearch = () => {
    setOpen(false);
    setQuery("");
    setDebouncedQuery("");
  };

  const handleSelect = (result: SearchResult) => {
    closeSearch();
    navigate({ to: result.to });
  };

  const groups: {
    kind: SearchResult["kind"];
    label: string;
  }[] = [
    { kind: "guest", label: t("guests") },
    { kind: "reservation", label: t("reservations") },
    { kind: "room", label: t("rooms") },
    { kind: "tour", label: t("tours") },
    { kind: "finance", label: t("finance") },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-full min-w-0 items-center gap-2.5 rounded-lg border border-border bg-background px-3 text-sm text-muted-foreground transition-all hover:border-gold/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("searchPlaceholder")}
      >
        <Search className="h-4 w-4 shrink-0" />

        <span className="min-w-0 flex-1 truncate text-start">{t("searchPlaceholder")}</span>

        <kbd
          dir="ltr"
          className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground lg:inline-flex"
        >
          Ctrl K
        </kbd>
      </button>

      <CommandDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeSearch();
          else setOpen(true);
        }}
        shouldFilter={false}
      >
        <CommandInput value={query} onValueChange={setQuery} placeholder={t("searchPlaceholder")} />

        <CommandList>
          {!query.trim() && (
            <div className="px-4 py-9 text-center">
              <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-xl bg-muted text-muted-foreground">
                <Search className="h-5 w-5" />
              </div>

              <p className="text-sm font-medium text-foreground">{tx("Search your property")}</p>

              <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
                {tx("Search guests, reservations, rooms, tours, and financial records.")}
              </p>
            </div>
          )}

          {query.trim().length > 0 && isFetching && (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground" role="status">
              {tx("Searching…")}
            </div>
          )}

          {query.trim().length > 0 && isError && !isFetching && (
            <div className="px-4 py-8 text-center text-sm text-destructive" role="alert">
              {error instanceof Error ? error.message : tx("Search failed. Please try again.")}
            </div>
          )}

          {query.trim().length > 0 && !isFetching && !isError && data.length === 0 && (
            <CommandEmpty>
              {tx("No matches found for")} &quot;
              <span dir="auto">{debouncedQuery}</span>&quot;.
            </CommandEmpty>
          )}

          {!isFetching &&
            !isError &&
            groups.map((group) => {
              const groupResults = data.filter((result) => result.kind === group.kind);

              if (groupResults.length === 0) return null;

              const Icon = icons[group.kind];

              return (
                <CommandGroup key={group.kind} heading={group.label}>
                  {groupResults.map((result) => (
                    <CommandItem
                      key={`${result.kind}-${result.id}`}
                      value={`${result.title} ${result.subtitle ?? ""} ${result.id}`}
                      onSelect={() => handleSelect(result)}
                      className="gap-3 py-3"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <Icon className="h-4 w-4" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {result.title}
                        </span>

                        {result.subtitle && (
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {result.subtitle}
                          </span>
                        )}
                      </span>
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
