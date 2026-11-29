import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guestService, inventoryService } from "@/services/api";
import { useSession } from "@/lib/session";
import type { Guest, InventoryItem } from "@/services/types";

export function EditGuestDialog({ guest }: { guest: Guest }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await guestService.update(guest.id, {
        full_name: String(data.get("full_name") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        phone: String(data.get("phone") ?? "").trim(),
        nationality: String(data.get("nationality") ?? "").trim(),
      });
      await query.invalidateQueries({ queryKey: ["guests"] });
      toast.success("Guest updated");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the guest");
    } finally {
      setSaving(false);
    }
  };
  if (!user?.permissionCodes.includes("guests.update")) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Edit guest</DialogTitle>
          <DialogDescription>
            Update the guest profile. Phone numbers are checked for duplicates by the backend.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`guest-name-${guest.id}`}>Full name</Label>
            <Input
              id={`guest-name-${guest.id}`}
              name="full_name"
              required
              defaultValue={guest.name}
              maxLength={200}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`guest-email-${guest.id}`}>Email</Label>
              <Input
                id={`guest-email-${guest.id}`}
                name="email"
                type="email"
                defaultValue={guest.email}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`guest-phone-${guest.id}`}>Phone</Label>
              <Input
                id={`guest-phone-${guest.id}`}
                name="phone"
                type="tel"
                required
                defaultValue={guest.phone}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`guest-country-${guest.id}`}>Nationality</Label>
            <Input
              id={`guest-country-${guest.id}`}
              name="nationality"
              defaultValue={guest.country === "—" ? "" : guest.country}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save guest
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditInventoryItemDialog({ item }: { item: InventoryItem }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await inventoryService.updateItem(item.id, {
        name: String(data.get("name") ?? "").trim(),
        sku: String(data.get("sku") ?? "").trim(),
        unit: String(data.get("unit") ?? "").trim(),
        minimum_quantity: Number(data.get("minimum_quantity")),
        unit_cost: Number(data.get("unit_cost")),
        location: String(data.get("location") ?? "").trim(),
      });
      await query.invalidateQueries({ queryKey: ["inventory"] });
      toast.success("Item updated");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the item");
    } finally {
      setSaving(false);
    }
  };
  if (!user?.permissionCodes.includes("inventory.manage")) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Edit inventory item</DialogTitle>
          <DialogDescription>
            Quantities change through stock movements, not here.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`item-name-${item.id}`}>Item name</Label>
            <Input
              id={`item-name-${item.id}`}
              name="name"
              required
              defaultValue={item.name}
              maxLength={180}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`item-sku-${item.id}`}>SKU</Label>
              <Input id={`item-sku-${item.id}`} name="sku" defaultValue={item.sku} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`item-unit-${item.id}`}>Unit</Label>
              <Input id={`item-unit-${item.id}`} name="unit" required defaultValue={item.unit} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`item-min-${item.id}`}>Minimum quantity</Label>
              <Input
                id={`item-min-${item.id}`}
                name="minimum_quantity"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={item.reorderAt}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`item-cost-${item.id}`}>Unit cost</Label>
              <Input
                id={`item-cost-${item.id}`}
                name="unit_cost"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={item.unitCost}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`item-location-${item.id}`}>Storage location</Label>
            <Input id={`item-location-${item.id}`} name="location" placeholder="Optional" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save item
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
