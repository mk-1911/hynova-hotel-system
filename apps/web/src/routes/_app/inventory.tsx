import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Package, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { RoleGate } from "@/components/app/role-gate";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { NewInventoryItemDialog, StockMovementDialog } from "@/components/app/create-dialogs";
import { useSession } from "@/lib/session";
import { Progress } from "@/components/ui/progress";
import { inventoryService } from "@/services/api";
import { money } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { hasPermissionCode } from "@/lib/navigation";
import type { InventoryItem } from "@/services/types";
import { WarehousePanel } from "@/components/app/warehouse-panel";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/inventory")({
  head: pageHead("Inventory", "Stock levels and reorder alerts."),
  component: () => (
    <RoleGate permission="inventory">
      <Page />
    </RoleGate>
  ),
});

const low = (i: InventoryItem) => i.stock <= i.reorderAt;
const columns: Column<InventoryItem>[] = [
  {
    key: "name",
    header: "Item",
    sort: (i) => i.name,
    cell: (i) => (
      <div>
        <p className="font-medium">{i.name}</p>
        <p className="text-xs text-muted-foreground">{i.sku}</p>
      </div>
    ),
  },
  { key: "cat", header: "Category", sort: (i) => i.category, cell: (i) => i.category },
  {
    key: "stock",
    header: "Stock level",
    sort: (i) => i.stock,
    cell: (i) => (
      <div className="w-40">
        <div className="mb-1 flex justify-between text-xs">
          <span className="tabular-nums">
            {i.stock} {i.unit}
          </span>
          <span className="text-muted-foreground">min {i.reorderAt}</span>
        </div>
        <Progress value={Math.min(100, (i.stock / (i.reorderAt * 3)) * 100)} className="h-1.5" />
      </div>
    ),
  },
  {
    key: "cost",
    header: "Unit cost",
    align: "end",
    sort: (i) => i.unitCost,
    cell: (i) => money(i.unitCost),
  },
  {
    key: "status",
    header: "Status",
    sort: (i) => (low(i) ? 0 : 1),
    cell: (i) => (
      <StatusBadge status={low(i) ? "low" : "ok"} label={low(i) ? "Reorder" : "In stock"} />
    ),
  },
  { key: "movement", header: "Stock movement", cell: (i) => <StockMovementDialog item={i} /> },
];

function Page() {
  const { user } = useSession();
  const { lang, t, tx } = useI18n();
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.inventory.forHotel(user?.hotelId),
    queryFn: () => inventoryService.list(),
  });
  const { data: lowItems = [] } = useQuery({
    queryKey: queryKeys.inventory.lowStock(user?.hotelId),
    queryFn: () => inventoryService.lowStock(),
  });
  const { data: categories = [] } = useQuery({
    queryKey: queryKeys.inventory.categories(user?.hotelId),
    queryFn: () => inventoryService.categories(),
  });
  const lowCount = lowItems.filter(
    (row) => Number(row.quantity) <= Number(row.minimum_quantity),
  ).length;
  const value = (data ?? []).reduce((a, i) => a + i.stock * i.unitCost, 0);
  const cats = categories.map((category) => category.name);
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow={t("operations")}
          title={t("inventory")}
          description={t("inventoryDescription")}
          actions={
            user && hasPermissionCode(user, "inventory.manage") ? (
              <NewInventoryItemDialog />
            ) : undefined
          }
        />
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard
            label={t("trackedItems")}
            value={String(data?.length ?? 0)}
            icon={Package}
            loading={isLoading}
          />
          <StatCard
            accent
            label={t("belowReorderLevel")}
            value={String(lowCount)}
            icon={AlertTriangle}
            loading={isLoading}
          />
          <StatCard
            label={t("stockValue")}
            value={money(value)}
            icon={Package}
            loading={isLoading}
          />
        </div>
        <div className="mb-6">
          <WarehousePanel />
        </div>
        <DataTable
          rows={data}
          loading={isLoading}
          columns={columns}
          rowKey={(i) => i.id}
          searchText={(i) => `${i.name} ${i.sku}`}
          searchPlaceholder={tx("Search item or SKU")}
          filters={[
            {
              key: "cat",
              label: "Category",
              options: cats.map((c) => ({ value: c, label: c })),
              get: (i) => i.category,
            },
            {
              key: "st",
              label: "Stock",
              options: [
                { value: "low", label: "Reorder" },
                { value: "ok", label: "In stock" },
              ],
              get: (i) => (low(i) ? "low" : "ok"),
            },
          ]}
          mobileCard={(i) => (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">
                  {i.stock} {i.unit} · min {i.reorderAt}
                </p>
              </div>
              <StatusBadge status={low(i) ? "low" : "ok"} label={low(i) ? "Reorder" : "In stock"} />
            </div>
          )}
        />
      </>
    </LocalizedTree>
  );
}
