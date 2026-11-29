import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { inventoryService } from "@/services/api";
import { useSession } from "@/lib/session";
import type { Supplier } from "@/services/types";

function NewSupplierDialog() {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await inventoryService.createSupplier({
        name: String(data.get("name") ?? "").trim(),
        supplier_code: String(data.get("code") ?? "").trim() || undefined,
        contact_name: String(data.get("contact") ?? "").trim() || undefined,
        email: String(data.get("email") ?? "").trim() || undefined,
        phone: String(data.get("phone") ?? "").trim() || undefined,
        address: String(data.get("address") ?? "").trim() || undefined,
      });
      await query.invalidateQueries({ queryKey: ["suppliers"] });
      toast.success("Supplier added");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add the supplier");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="h-4 w-4" />
          Add supplier
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Add supplier</DialogTitle>
          <DialogDescription>
            Suppliers are shared across your organization and used for stock purchasing.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="supplier-name">Supplier name</Label>
              <Input id="supplier-name" name="name" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supplier-code">Supplier code</Label>
              <Input id="supplier-code" name="code" placeholder="Optional" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="supplier-contact">Contact name</Label>
              <Input id="supplier-contact" name="contact" placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supplier-phone">Phone</Label>
              <Input id="supplier-phone" name="phone" type="tel" placeholder="Optional" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="supplier-email">Email</Label>
            <Input id="supplier-email" name="email" type="email" placeholder="Optional" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="supplier-address">Address</Label>
            <Input id="supplier-address" name="address" placeholder="Optional" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Add supplier
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const columns: Column<Supplier>[] = [
  {
    key: "name",
    header: "Supplier",
    sort: (s) => s.name,
    cell: (s) => (
      <div>
        <p className="font-medium">{s.name}</p>
        <p className="text-xs text-muted-foreground">{s.code || "No code"}</p>
      </div>
    ),
  },
  { key: "contact", header: "Contact", cell: (s) => s.contactName || "—" },
  {
    key: "email",
    header: "Email",
    cell: (s) => <span className="text-muted-foreground">{s.email || "—"}</span>,
  },
  {
    key: "phone",
    header: "Phone",
    cell: (s) => <span className="text-muted-foreground">{s.phone || "—"}</span>,
  },
];

export function SuppliersPanel() {
  const { user } = useSession();
  const { data = [], isLoading } = useQuery({
    queryKey: ["suppliers", user?.hotelId],
    queryFn: inventoryService.suppliers,
  });
  const canManage = Boolean(user?.permissionCodes.includes("inventory.manage"));
  return (
    <Panel
      title="Suppliers"
      action={canManage ? <NewSupplierDialog /> : undefined}
      className="mb-6"
    >
      <DataTable
        rows={data}
        loading={isLoading}
        columns={columns}
        rowKey={(s) => s.id}
        searchText={(s) => `${s.name} ${s.code} ${s.contactName} ${s.email} ${s.phone}`}
        searchPlaceholder="Search suppliers…"
        pageSize={5}
        emptyTitle="No suppliers yet"
        mobileCard={(s) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{s.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {s.contactName || s.email || s.phone || "No contact details"}
            </p>
          </div>
        )}
      />
    </Panel>
  );
}
