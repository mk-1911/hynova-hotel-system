import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  ChevronLeft,
  ChevronRight,
  Inbox,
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
  options: { value: string; label: string }[];
  get: (row: T) => string;
};

type Props<T> = {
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

export function DataTable<T>({
  rows,
  loading,
  columns,
  rowKey,
  searchText,
  filters = [],
  mobileCard,
  searchPlaceholder,
  toolbar,
  pageSize: initialSize = 10,
  emptyTitle,
}: Props<T>) {
  const { t, tx } = useI18n();
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(initialSize);

  const filtered = useMemo(() => {
    let out = rows ?? [];
    const s = q.trim().toLowerCase();
    if (s) out = out.filter((r) => searchText(r).toLowerCase().includes(s));
    for (const f of filters) {
      const v = active[f.key];
      if (v && v !== "all") out = out.filter((r) => f.get(r) === v);
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        const fn = col.sort;
        out = [...out].sort((a, b) => {
          const x = fn(a),
            y = fn(b);
          return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
        });
      }
    }
    return out;
  }, [rows, q, active, sort, columns, filters, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const slice = filtered.slice((current - 1) * size, current * size);
  const dirty = q !== "" || Object.values(active).some((v) => v && v !== "all");
  const reset = () => {
    setQ("");
    setActive({});
    setPage(1);
  };

  return (
    <div className="rounded-xl border bg-card shadow-card">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder ? tx(searchPlaceholder) : t("search")}
            className="h-10 ps-9"
            aria-label={t("search")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((f) => (
            <Select
              key={f.key}
              value={active[f.key] ?? "all"}
              onValueChange={(v) => {
                setActive((p) => ({ ...p, [f.key]: v }));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[150px]" aria-label={tx(f.label)}>
                <SelectValue placeholder={tx(f.label)} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {tx(f.label)}: {t("all")}
                </SelectItem>
                {f.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {tx(o.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}
          {dirty && (
            <Button
              variant="ghost"
              size="sm"
              onClick={reset}
              className="h-10 text-muted-foreground"
            >
              <X className="h-4 w-4" />
              {t("clearFilters")}
            </Button>
          )}
          {toolbar}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : slice.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={emptyTitle ? tx(emptyTitle) : t("noResults")}
          body={tx("Try a different search term or adjust the filters.")}
          action={
            dirty ? (
              <Button variant="outline" onClick={reset}>
                {t("clearFilters")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={cn(
                        "px-4 py-3 text-start text-xs font-medium uppercase tracking-wider text-muted-foreground",
                        c.align === "end" && "text-end",
                        c.className,
                      )}
                    >
                      {c.sort ? (
                        <button
                          className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                          onClick={() =>
                            setSort((p) =>
                              p?.key === c.key
                                ? { key: c.key, dir: p.dir === 1 ? -1 : 1 }
                                : { key: c.key, dir: 1 },
                            )
                          }
                        >
                          {tx(c.header)}
                          {sort?.key === c.key ? (
                            sort.dir === 1 ? (
                              <ArrowUp className="h-3 w-3" />
                            ) : (
                              <ArrowDown className="h-3 w-3" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        tx(c.header)
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((r) => (
                  <tr
                    key={rowKey(r)}
                    className="border-b last:border-0 transition-colors hover:bg-muted/40"
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          "px-4 py-3.5 align-middle",
                          c.align === "end" && "text-end font-numbers tabular-nums",
                          c.className,
                        )}
                      >
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y md:hidden">
            {slice.map((r) => (
              <li key={rowKey(r)} className="p-4">
                {mobileCard(r)}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="font-numbers">
            {filtered.length === 0 ? 0 : (current - 1) * size + 1}–
            {Math.min(current * size, filtered.length)}
          </span>{" "}
          {t("of")} <span className="font-numbers">{filtered.length}</span>
        </span>
        <div className="flex items-center gap-2">
          <Select
            value={String(size)}
            onValueChange={(v) => {
              setSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[90px]" aria-label={t("rowsPerPage")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[5, 10, 20, 50].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  <span className="font-numbers">{n}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={current <= 1}
            onClick={() => setPage(current - 1)}
            aria-label={tx("Previous page")}
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <span className="font-numbers tabular-nums">
            {current} / {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
            aria-label={tx("Next page")}
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </div>
  );
}
