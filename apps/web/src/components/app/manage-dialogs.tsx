import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { financeService, inventoryService, reservationService, roomService } from "@/services/api";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import type { Reservation, RoomType, Transaction } from "@/services/types";

const day = (value: string) => value.slice(0, 10);

/** Reservation dates can be moved while the booking is still open. Backend: PATCH /reservations/{id}. */
export function EditReservationDialog({ reservation }: { reservation: Reservation }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const checkIn = String(data.get("check_in") ?? "");
    const checkOut = String(data.get("check_out") ?? "");
    if (!checkIn || !checkOut) return;
    if (new Date(checkOut) <= new Date(checkIn)) {
      toast.error("Check-out must be after check-in");
      return;
    }
    setSaving(true);
    try {
      await reservationService.update(reservation.id, { check_in: checkIn, check_out: checkOut });
      await Promise.all([
        query.invalidateQueries({ queryKey: ["reservations"] }),
        query.invalidateQueries({ queryKey: ["dashboard"] }),
        query.invalidateQueries({ queryKey: ["rooms"] }),
      ]);
      toast.success("Reservation dates updated");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the reservation");
    } finally {
      setSaving(false);
    }
  };
  if (!user?.permissionCodes.includes("reservations.update")) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="h-3.5 w-3.5" />
          Dates
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Change stay dates</DialogTitle>
          <DialogDescription>
            Availability for the new dates is checked by the backend.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`res-in-${reservation.id}`}>Check-in</Label>
              <Input
                id={`res-in-${reservation.id}`}
                name="check_in"
                type="date"
                required
                defaultValue={day(reservation.checkIn)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`res-out-${reservation.id}`}>Check-out</Label>
              <Input
                id={`res-out-${reservation.id}`}
                name="check_out"
                type="date"
                required
                defaultValue={day(reservation.checkOut)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save dates
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Room type details. Backend: PATCH /room-types/{id}. */
export function EditRoomTypeDialog({ roomType }: { roomType: RoomType }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await roomService.updateType(roomType.id, {
        name: String(data.get("name") ?? "").trim(),
        capacity: Number(data.get("capacity")),
        base_rate: Number(data.get("base_rate")),
        description: String(data.get("description") ?? "").trim(),
      });
      await Promise.all([
        query.invalidateQueries({ queryKey: ["room-types"] }),
        query.invalidateQueries({ queryKey: ["rooms"] }),
      ]);
      toast.success("Room type updated");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the room type");
    } finally {
      setSaving(false);
    }
  };
  if (!user?.permissionCodes.includes("rooms.manage")) return null;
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
          <DialogTitle className="font-display text-2xl">Edit room type</DialogTitle>
          <DialogDescription>Name, capacity and the nightly base rate.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`rt-name-${roomType.id}`}>Name</Label>
            <Input
              id={`rt-name-${roomType.id}`}
              name="name"
              required
              maxLength={120}
              defaultValue={roomType.name}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`rt-cap-${roomType.id}`}>Capacity</Label>
              <Input
                id={`rt-cap-${roomType.id}`}
                name="capacity"
                type="number"
                min="1"
                max="100"
                step="1"
                required
                defaultValue={roomType.capacity}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`rt-rate-${roomType.id}`}>Base rate / night</Label>
              <Input
                id={`rt-rate-${roomType.id}`}
                name="base_rate"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={roomType.baseRate}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`rt-desc-${roomType.id}`}>Description</Label>
            <Input
              id={`rt-desc-${roomType.id}`}
              name="description"
              defaultValue={roomType.description}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save room type
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Room types are deactivated, never destroyed. Backend: DELETE /room-types/{id}. */
export function DeactivateRoomTypeButton({ roomType }: { roomType: RoomType }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const run = async () => {
    setBusy(true);
    try {
      await roomService.deleteType(roomType.id);
      await Promise.all([
        query.invalidateQueries({ queryKey: ["room-types"] }),
        query.invalidateQueries({ queryKey: ["rooms"] }),
      ]);
      toast.success("Room type deactivated");
      setConfirming(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not deactivate the room type");
    } finally {
      setBusy(false);
    }
  };
  if (!user?.permissionCodes.includes("rooms.manage")) return null;
  if (!confirming)
    return (
      <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
        <Trash2 className="h-3.5 w-3.5" />
        Deactivate
      </Button>
    );
  return (
    <span className="flex items-center gap-1.5 text-xs">
      Deactivate this type?
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => void run()}>
        Yes
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        No
      </Button>
    </span>
  );
}

/** Ledger entry edit. Backend: PATCH /finance/transactions/{id}. */
export function EditTransactionDialog({ transaction }: { transaction: Transaction }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<"Income" | "Expense">(
    transaction.type === "expense" ? "Expense" : "Income",
  );
  const [categoryId, setCategoryId] = useState<string>(transaction.categoryId ?? "");
  const query = useQueryClient();
  const { user } = useSession();
  const canManage = Boolean(user?.permissionCodes.includes("accounting.manage"));
  const { data: categories = [] } = useCategories("finance", open && canManage);
  const options = categories.filter((c) => String(c.category_type) === kind);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await financeService.updateTransaction(transaction.id, {
        transaction_type: kind,
        description: String(data.get("description") ?? "").trim(),
        amount: Number(data.get("amount")),
        transaction_date: String(data.get("date") ?? ""),
        payment_method: String(data.get("method") ?? "").trim() || undefined,
        reference_number: String(data.get("reference") ?? "").trim() || undefined,
        ...(categoryId ? { category_id: categoryId } : {}),
      });
      await Promise.all([
        query.invalidateQueries({ queryKey: ["transactions"] }),
        query.invalidateQueries({ queryKey: ["finance-summary"] }),
        query.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      toast.success("Transaction updated");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the transaction");
    } finally {
      setSaving(false);
    }
  };
  if (!canManage) return null;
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
          <DialogTitle className="font-display text-2xl">Edit transaction</DialogTitle>
          <DialogDescription>
            Corrections post to the same ledger entry. Amounts must stay above zero.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={kind}
                onValueChange={(value) => {
                  setKind(value as "Income" | "Expense");
                  setCategoryId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Income">Income</SelectItem>
                  <SelectItem value="Expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`tx-cat-${transaction.id}`}>Category</Label>
              <select
                id={`tx-cat-${transaction.id}`}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">Uncategorized</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`tx-desc-${transaction.id}`}>Description</Label>
            <Input
              id={`tx-desc-${transaction.id}`}
              name="description"
              required
              maxLength={500}
              defaultValue={transaction.description}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`tx-amt-${transaction.id}`}>Amount</Label>
              <Input
                id={`tx-amt-${transaction.id}`}
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                defaultValue={transaction.amount}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`tx-date-${transaction.id}`}>Date</Label>
              <Input
                id={`tx-date-${transaction.id}`}
                name="date"
                type="date"
                required
                defaultValue={day(transaction.date)}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`tx-method-${transaction.id}`}>Payment method</Label>
              <Input
                id={`tx-method-${transaction.id}`}
                name="method"
                placeholder="Cash, card, bank…"
                defaultValue={transaction.method === "—" ? "" : transaction.method}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`tx-ref-${transaction.id}`}>Reference number</Label>
              <Input id={`tx-ref-${transaction.id}`} name="reference" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save transaction
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Backend: DELETE /finance/transactions/{id}. */
export function DeleteTransactionButton({ transaction }: { transaction: Transaction }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const run = async () => {
    setBusy(true);
    try {
      await financeService.deleteTransaction(transaction.id);
      await Promise.all([
        query.invalidateQueries({ queryKey: ["transactions"] }),
        query.invalidateQueries({ queryKey: ["finance-summary"] }),
        query.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      toast.success("Transaction deleted");
      setConfirming(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the transaction");
    } finally {
      setBusy(false);
    }
  };
  if (!user?.permissionCodes.includes("accounting.manage")) return null;
  if (!confirming)
    return (
      <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </Button>
    );
  return (
    <span className="flex items-center gap-1.5 text-xs">
      Delete this entry?
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => void run()}>
        Yes
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        No
      </Button>
    </span>
  );
}

type CategoryScope = "finance" | "inventory";

type CategoryRow = { id: string; name: string; category_type?: string };

function useCategories(scope: CategoryScope, enabled: boolean) {
  const { user } = useSession();
  return useQuery<CategoryRow[]>({
    queryKey: [`${scope}-categories`, user?.hotelId],
    queryFn: async () =>
      (scope === "finance"
        ? await financeService.categories()
        : await inventoryService.categories()) as CategoryRow[],
    enabled,
  });
}

/** Categories list with inline creation. Finance and inventory use separate endpoints. */
export function CategoriesPanel({ scope }: { scope: CategoryScope }) {
  const { user } = useSession();
  const { tx } = useI18n();
  const codes = user?.permissionCodes ?? [];
  const viewCode = scope === "finance" ? "accounting.view" : "inventory.view";
  const manageCode = scope === "finance" ? "accounting.manage" : "inventory.manage";
  const canView = codes.includes(viewCode) || codes.includes(manageCode);
  const canManage = codes.includes(manageCode);
  const { data = [], isLoading } = useCategories(scope, canView);
  if (!canView) return null;
  return (
    <div className="rounded-xl border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold">
            {scope === "finance" ? "Finance categories" : "Inventory categories"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {scope === "finance"
              ? "Income and expense categories used when posting transactions."
              : "Grouping used by inventory items."}
          </p>
        </div>
        {canManage && <NewCategoryDialog scope={scope} />}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {isLoading ? (
          <span className="text-sm text-muted-foreground">Loading…</span>
        ) : data.length === 0 ? (
          <span className="text-sm text-muted-foreground">No categories yet.</span>
        ) : (
          data.map((c) => (
            <span
              key={c.id}
              className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
            >
              {c.name}
              {scope === "finance" && c.category_type ? ` · ${tx(c.category_type)}` : ""}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

export function NewCategoryDialog({ scope }: { scope: CategoryScope }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<"Income" | "Expense">("Income");
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    if (!name) return;
    setSaving(true);
    try {
      if (scope === "finance") {
        await financeService.createCategory({ name, category_type: kind });
      } else {
        await inventoryService.createCategory({ name });
      }
      await query.invalidateQueries({ queryKey: [`${scope}-categories`] });
      toast.success("Category created");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the category");
    } finally {
      setSaving(false);
    }
  };
  if (
    !user?.permissionCodes.includes(scope === "finance" ? "accounting.manage" : "inventory.manage")
  )
    return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="h-3.5 w-3.5" />
          New category
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New category</DialogTitle>
          <DialogDescription>
            {scope === "finance"
              ? "Finance categories are typed as income or expense."
              : "Inventory categories group similar items."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor={`cat-name-${scope}`}>Name</Label>
            <Input id={`cat-name-${scope}`} name="name" required maxLength={120} />
          </div>
          {scope === "finance" && (
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={kind}
                onValueChange={(value) => setKind(value as "Income" | "Expense")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Income">Income</SelectItem>
                  <SelectItem value="Expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Create category
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
