import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
  X,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import { EmptyState } from "./empty-state";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
  align?: "end";
};

export type Filter<T> = {
  key: string;
  label: string;
  options: {
    value: string;
    label: string;
  }[];
  get: (row: T) => string;
};

type SortState = {
  key: string;
  dir: 1 | -1;
};

type DataTableProps<T> = {
  rows: T[] | undefined;
  loading?: boolean;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  searchText: (row: T) => string;
  filters?: Filter<T>[];
  mobileCard: (row: T) => ReactNode;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  pageSize?: number;
  emptyTitle?: string;
};

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50];

function compareValues(first: string | number, second: string | number): number {
  if (typeof first === "number" && typeof second === "number") {
    return first - second;
  }

  return String(first).localeCompare(String(second), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export function DataTable<T>({
  rows,
  loading = false,
  columns,
  rowKey,
  searchText,
  filters = [],
  mobileCard,
  searchPlaceholder,
  toolbar,
  pageSize: initialPageSize = 10,
  emptyTitle,
}: DataTableProps<T>) {
  const { t, tx } = useI18n();

  const [query, setQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const filteredRows = useMemo(() => {
    let result = [...(rows ?? [])];

    const normalizedQuery = query.trim().toLocaleLowerCase();

    if (normalizedQuery) {
      result = result.filter((row) =>
        searchText(row).toLocaleLowerCase().includes(normalizedQuery),
      );
    }

    for (const filter of filters) {
      const selectedValue = activeFilters[filter.key];

      if (selectedValue && selectedValue !== "all") {
        result = result.filter((row) => filter.get(row) === selectedValue);
      }
    }

    if (sort) {
      const column = columns.find((candidate) => candidate.key === sort.key);

      if (column?.sort) {
        const getValue = column.sort;

        result.sort((first, second) => compareValues(getValue(first), getValue(second)) * sort.dir);
      }
    }

    return result;
  }, [rows, query, activeFilters, filters, sort, columns, searchText]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));

  const currentPage = Math.min(page, totalPages);

  const visibleRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    Object.values(activeFilters).some((value) => value && value !== "all");

  const resetFilters = () => {
    setQuery("");
    setActiveFilters({});
    setPage(1);
  };

  const toggleSort = (key: string) => {
    setSort((current) => {
      if (current?.key !== key) {
        return { key, dir: 1 };
      }

      return {
        key,
        dir: current.dir === 1 ? -1 : 1,
      };
    });

    setPage(1);
  };

  const firstVisible = filteredRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;

  const lastVisible = Math.min(currentPage * pageSize, filteredRows.length);

  return (
    <section className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-card">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-border/70 p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />

          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder ? tx(searchPlaceholder) : t("search")}
            className="h-10 rounded-lg ps-9"
            aria-label={t("search")}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => (
            <Select
              key={filter.key}
              value={activeFilters[filter.key] ?? "all"}
              onValueChange={(value) => {
                setActiveFilters((previous) => ({
                  ...previous,
                  [filter.key]: value,
                }));
                setPage(1);
              }}
            >
              <SelectTrigger
                className="h-10 w-full min-w-[140px] sm:w-[160px]"
                aria-label={tx(filter.label)}
              >
                <SelectValue placeholder={tx(filter.label)} />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="all">
                  {tx(filter.label)}: {t("all")}
                </SelectItem>

                {filter.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {tx(option.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-10 text-muted-foreground"
            >
              <X className="h-4 w-4" />
              {t("clearFilters")}
            </Button>
          )}

          {toolbar}
        </div>
      </div>

      {/* Table content */}
      {loading ? (
        <div className="space-y-3 p-4" aria-label={tx("Loading…")} aria-busy="true">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={emptyTitle || t("noResults")}
          body={tx("Try a different search term or adjust the filters.")}
          action={
            hasActiveFilters ? (
              <Button type="button" variant="outline" onClick={resetFilters}>
                {t("clearFilters")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-muted/35">
                  {columns.map((column) => {
                    const isSorted = sort?.key === column.key;

                    return (
                      <th
                        key={column.key}
                        scope="col"
                        aria-sort={
                          isSorted ? (sort.dir === 1 ? "ascending" : "descending") : "none"
                        }
                        className={cn(
                          "whitespace-nowrap px-4 py-3.5 text-start text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground",
                          column.align === "end" && "text-end",
                          column.className,
                        )}
                      >
                        {column.sort ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              column.align === "end" && "ms-auto",
                            )}
                          >
                            {tx(column.header)}

                            {isSorted ? (
                              sort.dir === 1 ? (
                                <ArrowUp className="h-3.5 w-3.5" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5" />
                              )
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 opacity-40" />
                            )}
                          </button>
                        ) : (
                          tx(column.header)
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {visibleRows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/30"
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          "px-4 py-3.5 align-middle",
                          column.align === "end" && "text-end tabular-nums",
                          column.className,
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="divide-y divide-border/60 md:hidden">
            {visibleRows.map((row) => (
              <li key={rowKey(row)} className="p-4">
                {mobileCard(row)}
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Pagination */}
      <footer className="flex flex-col gap-3 border-t border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground sm:text-sm">
          <span className="font-medium tabular-nums text-foreground">
            {firstVisible}–{lastVisible}
          </span>{" "}
          {t("of")}{" "}
          <span className="font-medium tabular-nums text-foreground">{filteredRows.length}</span>
        </p>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[100px]" aria-label={t("rowsPerPage")}>
              <SelectValue />
            </SelectTrigger>

            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} / page
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={currentPage <= 1 || loading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </Button>

            <span className="min-w-[52px] text-center text-xs tabular-nums text-muted-foreground">
              {currentPage} / {totalPages}
            </span>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={currentPage >= totalPages || loading}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </Button>
          </div>
        </div>
      </footer>
    </section>
  );
}
