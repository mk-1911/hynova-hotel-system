import { queryKeys } from "@/services/query-keys";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Warehouse, Plus, Boxes } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/app/page-header";
import { inventoryService } from "@/services/api";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";

type WarehouseRecord = {
  id: string;
  name: string;
  location?: string | null;
  is_active: boolean;
};

type WarehouseProduct = {
  id: string;
  name: string;
};

type StockRecord = {
  product_id: string;
  name: string;
  sku?: string | null;
  quantity: number;
  unit: string;
};

const MOVEMENT_TYPES = [
  "Purchase",
  "Sale",
  "Return_In",
  "Return_Out",
  "Transfer_In",
  "Transfer_Out",
  "Adjustment_In",
  "Adjustment_Out",
  "Damage",
  "Loss",
  "Consumption",
];

export function WarehousePanel() {
  const { user } = useSession();
  const { tx } = useI18n();
  const qc = useQueryClient();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const [product, setProduct] = useState({
    name: "",
    sku: "",
    unit: "unit",
    minimum_stock: "0",
  });

  const [movement, setMovement] = useState({
    product_id: "",
    movement_type: "Purchase",
    quantity: "1",
  });

  const branchId =
    user?.branchId ??
    (user ? user.hotels.find((hotel) => hotel.id === user.hotelId)?.branch_id : undefined);

  const canManage = user?.permissionCodes?.includes("inventory.manage") ?? false;

  const { data: products = [] } = useQuery({
    queryKey: queryKeys.warehouseProducts.all,
    queryFn: () => inventoryService.products(),
  });

  const { data: warehouses = [], isLoading } = useQuery({
    queryKey: queryKeys.warehouses.forScope(user?.organizationId, branchId),
    queryFn: () => inventoryService.warehouses(),
  });

  const { data: stock = [], isLoading: stockLoading } = useQuery({
    queryKey: queryKeys.warehouseStock.forWarehouse(selected),
    queryFn: () => inventoryService.warehouseStock(selected!),
    enabled: Boolean(selected),
  });

  const createWarehouse = useMutation({
    mutationFn: () =>
      inventoryService.createWarehouse({
        name: name.trim(),
        location: location.trim() || undefined,
        ...(branchId ? { branch_id: branchId } : {}),
      }),
    onSuccess: async () => {
      setName("");
      setLocation("");
      await qc.invalidateQueries({ queryKey: queryKeys.warehouses.all });
      toast.success(tx("Warehouse created"));
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : tx("Could not create warehouse")),
  });

  const createProduct = useMutation({
    mutationFn: () =>
      inventoryService.createProduct({
        name: product.name.trim(),
        sku: product.sku.trim() || undefined,
        unit: product.unit.trim(),
        minimum_stock: Number(product.minimum_stock),
      }),
    onSuccess: async () => {
      setProduct({
        name: "",
        sku: "",
        unit: "unit",
        minimum_stock: "0",
      });
      await qc.invalidateQueries({ queryKey: queryKeys.warehouseProducts.all });
      toast.success(tx("Product created"));
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : tx("Could not create product")),
  });

  const createMovement = useMutation({
    mutationFn: () =>
      inventoryService.createWarehouseMovement(selected!, {
        product_id: movement.product_id,
        movement_type: movement.movement_type,
        quantity: Number(movement.quantity),
      }),
    onSuccess: async () => {
      setMovement((current) => ({
        ...current,
        quantity: "1",
      }));
      await qc.invalidateQueries({
        queryKey: queryKeys.warehouseStock.forWarehouse(selected),
      });
      toast.success(tx("Stock movement recorded"));
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : tx("Could not record stock movement")),
  });

  const warehouseList = warehouses as WarehouseRecord[];
  const productList = products as WarehouseProduct[];
  const stockList = stock as StockRecord[];

  return (
    <Panel title="Warehouses">
      <div className="grid gap-5 p-4 sm:p-5">
        {canManage && (
          <form
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) createWarehouse.mutate();
            }}
          >
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="warehouse-name">{tx("Warehouse name")}</Label>
              <Input
                id="warehouse-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={tx("Main store")}
                required
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="warehouse-location">{tx("Location")}</Label>
              <Input
                id="warehouse-location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder={tx("Building / floor")}
              />
            </div>

            <Button
              type="submit"
              disabled={createWarehouse.isPending || !name.trim()}
              className="w-full sm:w-auto"
            >
              <Plus className="me-2 h-4 w-4" />
              {tx("Add warehouse")}
            </Button>
          </form>
        )}

        {isLoading ? (
          <p className="py-4 text-sm text-muted-foreground">{tx("Loading warehouses…")}</p>
        ) : warehouseList.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            <Warehouse className="mx-auto mb-3 h-6 w-6" />
            {tx("No warehouses configured for this branch.")}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {warehouseList.map((warehouse) => (
              <button
                key={warehouse.id}
                type="button"
                onClick={() => setSelected(warehouse.id)}
                aria-pressed={selected === warehouse.id}
                className={`min-w-0 rounded-xl border p-4 text-start transition-all hover:border-gold/50 hover:shadow-card ${
                  selected === warehouse.id
                    ? "border-gold bg-accent/40 shadow-card"
                    : "border-border bg-card"
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Warehouse className="h-4 w-4 shrink-0 text-gold" />
                  <span className="truncate">{warehouse.name}</span>
                </span>

                <span className="mt-2 block truncate text-xs text-muted-foreground">
                  {warehouse.location || tx("No location set")}
                </span>

                <span className="mt-1 block text-xs text-muted-foreground">
                  {tx(warehouse.is_active ? "Active" : "Inactive")}
                </span>
              </button>
            ))}
          </div>
        )}

        {canManage && (
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              {tx("Add a stock product")}
            </summary>

            <form
              className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();

                if (
                  !product.name.trim() ||
                  !product.unit.trim() ||
                  Number(product.minimum_stock) < 0
                ) {
                  return;
                }

                createProduct.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label>{tx("Product name")}</Label>
                <Input
                  required
                  value={product.name}
                  onChange={(event) => setProduct({ ...product, name: event.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{tx("SKU")}</Label>
                <Input
                  value={product.sku}
                  onChange={(event) => setProduct({ ...product, sku: event.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{tx("Unit")}</Label>
                <Input
                  required
                  value={product.unit}
                  onChange={(event) => setProduct({ ...product, unit: event.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{tx("Minimum stock")}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={product.minimum_stock}
                  onChange={(event) =>
                    setProduct({
                      ...product,
                      minimum_stock: event.target.value,
                    })
                  }
                />
              </div>

              <div className="sm:col-span-2 xl:col-span-4">
                <Button
                  type="submit"
                  size="sm"
                  disabled={createProduct.isPending || !product.name.trim() || !product.unit.trim()}
                >
                  {tx(createProduct.isPending ? "Saving…" : "Create product")}
                </Button>
              </div>
            </form>
          </details>
        )}

        {selected && (
          <section className="min-w-0 border-t pt-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <Boxes className="h-4 w-4 text-gold" />
              {tx("Warehouse stock")}
            </div>

            {stockLoading ? (
              <p className="py-3 text-sm text-muted-foreground">{tx("Loading stock ledger…")}</p>
            ) : stockList.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                {tx("No product stock has been recorded.")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-3 text-start font-medium">{tx("Product")}</th>
                      <th className="px-3 py-3 text-end font-medium">{tx("Stock level")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stockList.map((item) => (
                      <tr key={item.product_id}>
                        <td className="px-3 py-3">
                          <span className="block font-medium">{item.name}</span>
                          {item.sku && (
                            <span className="text-xs text-muted-foreground">{item.sku}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-end tabular-nums">
                          {Number(item.quantity)} {item.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canManage && (
              <form
                className="mt-5 grid gap-3 border-t pt-5 sm:grid-cols-2 xl:grid-cols-4"
                onSubmit={(event) => {
                  event.preventDefault();

                  if (
                    !movement.product_id ||
                    !Number.isFinite(Number(movement.quantity)) ||
                    Number(movement.quantity) <= 0
                  ) {
                    return;
                  }

                  createMovement.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label>{tx("Product")}</Label>
                  <select
                    required
                    className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
                    value={movement.product_id}
                    onChange={(event) =>
                      setMovement({
                        ...movement,
                        product_id: event.target.value,
                      })
                    }
                  >
                    <option value="">{tx("Select product")}</option>
                    {productList.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>{tx("Movement")}</Label>
                  <select
                    className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
                    value={movement.movement_type}
                    onChange={(event) =>
                      setMovement({
                        ...movement,
                        movement_type: event.target.value,
                      })
                    }
                  >
                    {MOVEMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {tx(type.replaceAll("_", " "))}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>{tx("Quantity")}</Label>
                  <Input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={movement.quantity}
                    onChange={(event) =>
                      setMovement({
                        ...movement,
                        quantity: event.target.value,
                      })
                    }
                  />
                </div>

                <div className="flex items-end">
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={
                      createMovement.isPending ||
                      !movement.product_id ||
                      Number(movement.quantity) <= 0
                    }
                  >
                    {tx(createMovement.isPending ? "Saving…" : "Record movement")}
                  </Button>
                </div>
              </form>
            )}
          </section>
        )}
      </div>
    </Panel>
  );
}
