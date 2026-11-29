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

export function WarehousePanel() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [product, setProduct] = useState({ name: "", sku: "", unit: "unit", minimum_stock: "0" });
  const [movement, setMovement] = useState({
    product_id: "",
    movement_type: "Purchase",
    quantity: "1",
  });
  const { data: products = [] } = useQuery({
    queryKey: ["warehouse-products"],
    queryFn: inventoryService.products,
  });
  const { data = [], isLoading } = useQuery({
    queryKey: ["warehouses", user?.organizationId, user?.branchId],
    queryFn: inventoryService.warehouses,
  });
  const { data: stock = [], isLoading: stockLoading } = useQuery({
    queryKey: ["warehouse-stock", selected],
    queryFn: () => inventoryService.warehouseStock(selected!),
    enabled: Boolean(selected),
  });
  const createProduct = useMutation({
    mutationFn: () =>
      inventoryService.createProduct({
        name: product.name.trim(),
        sku: product.sku.trim() || undefined,
        unit: product.unit,
        minimum_stock: Number(product.minimum_stock),
      }),
    onSuccess: async () => {
      setProduct({ name: "", sku: "", unit: "unit", minimum_stock: "0" });
      await qc.invalidateQueries({ queryKey: ["warehouse-products"] });
      toast.success("Product created");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create product"),
  });
  const createMovement = useMutation({
    mutationFn: () =>
      inventoryService.createWarehouseMovement(selected!, {
        product_id: movement.product_id,
        movement_type: movement.movement_type,
        quantity: Number(movement.quantity),
      }),
    onSuccess: async () => {
      setMovement({ ...movement, quantity: "1" });
      await qc.invalidateQueries({ queryKey: ["warehouse-stock", selected] });
      toast.success("Stock movement recorded");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not record stock movement"),
  });
  const create = useMutation({
    mutationFn: () =>
      inventoryService.createWarehouse({
        name: name.trim(),
        location: location.trim() || undefined,
        ...(branchId ? { branch_id: branchId } : {}),
      }),
    onSuccess: async () => {
      setName("");
      setLocation("");
      await qc.invalidateQueries({ queryKey: ["warehouses"] });
      toast.success("Warehouse created");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create warehouse"),
  });
  const branchId =
    user?.branchId ??
    (user ? user.hotels.find((h) => h.id === user.hotelId)?.branch_id : undefined);
  const canManage = user?.permissionCodes.includes("inventory.manage");
  return (
    <Panel title="Warehouses">
      <div className="grid gap-4 p-5">
        {canManage && (
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) create.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-name">Warehouse name</Label>
              <Input
                id="warehouse-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Main store"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-location">Location</Label>
              <Input
                id="warehouse-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Building / floor"
              />
            </div>
            <Button type="submit" disabled={create.isPending || !name.trim()}>
              <Plus className="me-2 h-4 w-4" />
              Add warehouse
            </Button>
          </form>
        )}
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading warehouses…</p>
        ) : data.length === 0 ? (
          <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
            <Warehouse className="mx-auto mb-2 h-5 w-5" />
            No warehouses configured for this branch.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((w: any) => (
              <button
                key={w.id}
                onClick={() => setSelected(w.id)}
                className={`rounded-lg border p-3 text-start transition-colors hover:border-gold/50 ${selected === w.id ? "border-gold bg-accent/40" : ""}`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <Warehouse className="h-4 w-4 text-gold" />
                  {w.name}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {w.location || "No location set"} · {w.is_active ? "Active" : "Inactive"}
                </span>
              </button>
            ))}
          </div>
        )}
        {canManage && (
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm font-medium">Add a stock product</summary>
            <form
              className="mt-3 grid gap-3 sm:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                createProduct.mutate();
              }}
            >
              <div className="space-y-1">
                <Label>Product name</Label>
                <Input
                  required
                  value={product.name}
                  onChange={(e) => setProduct({ ...product, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>SKU</Label>
                <Input
                  value={product.sku}
                  onChange={(e) => setProduct({ ...product, sku: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Unit</Label>
                <Input
                  required
                  value={product.unit}
                  onChange={(e) => setProduct({ ...product, unit: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Minimum stock</Label>
                <Input
                  type="number"
                  min="0"
                  value={product.minimum_stock}
                  onChange={(e) => setProduct({ ...product, minimum_stock: e.target.value })}
                />
              </div>
              <div className="sm:col-span-4">
                <Button type="submit" size="sm" disabled={createProduct.isPending}>
                  {createProduct.isPending ? "Saving…" : "Create product"}
                </Button>
              </div>
            </form>
          </details>
        )}
        {selected && (
          <div className="border-t pt-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Boxes className="h-4 w-4" />
              Warehouse stock
            </div>
            {stockLoading ? (
              <p className="text-sm text-muted-foreground">Loading stock ledger…</p>
            ) : stock.length === 0 ? (
              <p className="text-sm text-muted-foreground">No product stock has been recorded.</p>
            ) : (
              <div className="space-y-2">
                {stock.map((item: any) => (
                  <div
                    key={item.product_id}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {item.name}{" "}
                      <span className="text-xs text-muted-foreground">{item.sku || ""}</span>
                    </span>
                    <span className="shrink-0 font-numbers tabular-nums">
                      {Number(item.quantity)} {item.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {canManage && (
              <form
                className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  createMovement.mutate();
                }}
              >
                <div className="space-y-1">
                  <Label>Product</Label>
                  <select
                    required
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={movement.product_id}
                    onChange={(e) => setMovement({ ...movement, product_id: e.target.value })}
                  >
                    <option value="">Select product</option>
                    {products.map((p: any) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Movement</Label>
                  <select
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                    value={movement.movement_type}
                    onChange={(e) => setMovement({ ...movement, movement_type: e.target.value })}
                  >
                    {[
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
                    ].map((v) => (
                      <option key={v} value={v}>
                        {v.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Quantity</Label>
                  <Input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={movement.quantity}
                    onChange={(e) => setMovement({ ...movement, quantity: e.target.value })}
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createMovement.isPending || !movement.product_id}
                  >
                    {createMovement.isPending ? "Saving…" : "Record movement"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
