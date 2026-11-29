import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Field } from "./form-field";
import { financeService, guestService, inventoryService, roomService } from "@/services/api";
import type { InventoryItem } from "@/services/types";
import { useSession } from "@/lib/session";

function EntryDialog({
  title,
  description,
  children,
  trigger,
  onSubmit,
  loading,
  open,
  setOpen,
}: {
  title: string;
  description: string;
  children: ReactNode;
  trigger?: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  loading: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="h-4 w-4" />
            {title}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewGuestDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const query = useQueryClient();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLoading(true);
    try {
      await guestService.create({
        full_name: String(data.get("name")),
        email: String(data.get("email") || "") || undefined,
        phone: String(data.get("phone")),
      });
      await query.invalidateQueries({ queryKey: ["guests"] });
      toast.success("Guest created");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create guest");
    } finally {
      setLoading(false);
    }
  };
  return (
    <EntryDialog
      title="Add guest"
      description="Create a guest profile in your organization."
      open={open}
      setOpen={setOpen}
      loading={loading}
      onSubmit={submit}
    >
      <Field label="Full name" name="name" required />{" "}
      <Field label="Email" name="email" type="email" />{" "}
      <Field label="Phone" name="phone" type="tel" required />
    </EntryDialog>
  );
}

export function NewRoomTypeDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!user?.hotelId) return;
    setLoading(true);
    try {
      await roomService.createRoomType({
        hotel_id: user.hotelId,
        name: String(data.get("name")),
        capacity: Number(data.get("capacity")),
        base_rate: Number(data.get("base_rate")),
        description: String(data.get("description") || ""),
      });
      await query.invalidateQueries({ queryKey: ["room-types"] });
      toast.success("Room type created");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create room type");
    } finally {
      setLoading(false);
    }
  };
  return (
    <EntryDialog
      title="Add room type"
      description="Define a room category and its nightly base rate."
      open={open}
      setOpen={setOpen}
      loading={loading}
      onSubmit={submit}
    >
      <Field label="Room type name" name="name" required />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Guest capacity"
          name="capacity"
          type="number"
          min={1}
          defaultValue="2"
          required
        />
        <Field label="Base rate" name="base_rate" type="number" min={0.01} step="0.01" required />
      </div>
      <Field label="Description" name="description" />
    </EntryDialog>
  );
}

export function NewRoomDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const types = useQuery({
    queryKey: ["room-types", user?.hotelId],
    queryFn: roomService.types,
    enabled: open,
  });
  const [typeId, setTypeId] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!user?.hotelId) return;
    if (!typeId) {
      toast.error("Choose a room type before saving.");
      return;
    }
    setLoading(true);
    try {
      await roomService.createRoom({
        hotel_id: user.hotelId,
        room_type_id: typeId,
        room_number: String(data.get("room_number")),
        floor_number: Number(data.get("floor_number")),
      });
      await query.invalidateQueries({ queryKey: ["rooms"] });
      toast.success("Room created");
      setOpen(false);
      setTypeId("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create room");
    } finally {
      setLoading(false);
    }
  };
  return (
    <EntryDialog
      title="Add room"
      description="Add a room to the selected property."
      open={open}
      setOpen={setOpen}
      loading={loading}
      onSubmit={submit}
    >
      <Field label="Room number" name="room_number" required />
      <Field label="Floor" name="floor_number" type="number" defaultValue="1" required />
      <div className="space-y-1.5">
        <Label>Room type</Label>
        <Select value={typeId} onValueChange={setTypeId}>
          <SelectTrigger>
            <SelectValue placeholder="Select a room type" />
          </SelectTrigger>
          <SelectContent>
            {(types.data ?? []).map((type) => (
              <SelectItem key={type.id} value={type.id}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">Choose a room type before saving.</p>
    </EntryDialog>
  );
}

export function NewInventoryItemDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!user?.hotelId) return;
    setLoading(true);
    try {
      await inventoryService.create({
        name: String(data.get("name")),
        sku: String(data.get("sku") || "") || undefined,
        unit: String(data.get("unit")),
        quantity: Number(data.get("quantity")),
        minimum_quantity: Number(data.get("minimum_quantity")),
        unit_cost: Number(data.get("unit_cost")),
        location: String(data.get("location") || "") || undefined,
      });
      await query.invalidateQueries({ queryKey: ["inventory"] });
      toast.success("Inventory item created");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create inventory item");
    } finally {
      setLoading(false);
    }
  };
  return (
    <EntryDialog
      title="Add inventory item"
      description="Set opening stock and its reorder threshold."
      open={open}
      setOpen={setOpen}
      loading={loading}
      onSubmit={submit}
    >
      <Field label="Item name" name="name" required />
      <div className="grid grid-cols-2 gap-3">
        <Field label="SKU" name="sku" />
        <Field label="Unit" name="unit" defaultValue="unit" required />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field
          label="Opening quantity"
          name="quantity"
          type="number"
          min={0}
          defaultValue="0"
          required
        />
        <Field
          label="Minimum stock"
          name="minimum_quantity"
          type="number"
          min={0}
          defaultValue="0"
          required
        />
        <Field
          label="Unit cost"
          name="unit_cost"
          type="number"
          min={0}
          step="0.01"
          defaultValue="0"
          required
        />
      </div>
      <Field label="Storage location" name="location" />
    </EntryDialog>
  );
}

export function NewTransactionDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const query = useQueryClient();
  const { user } = useSession();
  const today = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();
  const [kind, setKind] = useState<"Income" | "Expense">("Income");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!user?.hotelId) return;
    setLoading(true);
    try {
      await financeService.create({
        transaction_type: kind,
        description: String(data.get("description")),
        amount: Number(data.get("amount")),
        currency: String(data.get("currency") || "EGP").toUpperCase(),
        payment_method: String(data.get("method") || "") || undefined,
        reference_number: String(data.get("reference") || "") || undefined,
        transaction_date: String(data.get("date")),
        notes: String(data.get("notes") || "") || undefined,
      });
      await query.invalidateQueries({ queryKey: ["transactions"] });
      await query.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Transaction recorded");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record transaction");
    } finally {
      setLoading(false);
    }
  };
  return (
    <EntryDialog
      title="Record transaction"
      description="Save an income or expense transaction to the hotel ledger."
      open={open}
      setOpen={setOpen}
      loading={loading}
      onSubmit={submit}
    >
      <div className="space-y-1.5">
        <Label>Transaction type</Label>
        <Select value={kind} onValueChange={(value) => setKind(value as "Income" | "Expense")}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Income">Income</SelectItem>
            <SelectItem value="Expense">Expense</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Field label="Description" name="description" required />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount" name="amount" type="number" min={0.01} step="0.01" required />
        <Field label="Currency" name="currency" defaultValue="EGP" maxLength={3} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Transaction date" name="date" type="date" defaultValue={today} required />
        <Field label="Payment method" name="method" placeholder="Cash, card, bank…" />
      </div>
      <Field label="Reference number" name="reference" />
      <Field label="Notes" name="notes" />
    </EntryDialog>
  );
}

export function StockMovementDialog({ item }: { item: InventoryItem }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [kind, setKind] = useState<"Stock_In" | "Stock_Out" | "Adjustment">("Stock_In");
  const query = useQueryClient();
  const { user } = useSession();
  if (!user?.permissionCodes.includes("inventory.manage")) return null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLoading(true);
    try {
      await inventoryService.createMovement(item.id, {
        movement_type: kind,
        quantity: Number(data.get("quantity")),
        notes: String(data.get("notes") || "") || undefined,
      });
      await query.invalidateQueries({ queryKey: ["inventory"] });
      toast.success("Stock movement recorded");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record stock movement");
    } finally {
      setLoading(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Adjust
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Stock movement · {item.name}</DialogTitle>
          <DialogDescription>
            Current quantity: {item.stock} {item.unit}. Stock cannot be reduced below zero.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label>Movement type</Label>
            <Select value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Stock_In">Stock in</SelectItem>
                <SelectItem value="Stock_Out">Stock out</SelectItem>
                <SelectItem value="Adjustment">Adjustment</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Field label="Quantity" name="quantity" type="number" min={0.01} step="0.01" required />
          <Field label="Notes" name="notes" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}Record movement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RoomStatusDialog({
  roomId,
  roomNumber,
  currentStatus,
}: {
  roomId: string;
  roomNumber: string;
  currentStatus: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<
    "Available" | "Reserved" | "Maintenance" | "Cleaning" | "Out_of_Service"
  >(
    currentStatus === "maintenance"
      ? "Maintenance"
      : currentStatus === "cleaning"
        ? "Cleaning"
        : currentStatus === "reserved"
          ? "Reserved"
          : currentStatus === "out_of_service"
            ? "Out_of_Service"
            : "Available",
  );
  const query = useQueryClient();
  const { user } = useSession();
  if (!user?.permissionCodes.includes("rooms.manage")) return null;
  if (currentStatus === "occupied")
    return <span className="text-xs text-muted-foreground">Check-in managed</span>;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    try {
      await roomService.updateRoomStatus(roomId, status);
      await query.invalidateQueries({ queryKey: ["rooms"] });
      await query.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(`Room ${roomNumber} status updated`);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update room status");
    } finally {
      setLoading(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Status
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Room {roomNumber} status</DialogTitle>
          <DialogDescription>
            Occupied status is controlled by the reservation check-in workflow.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label>Operational status</Label>
            <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Available">Available</SelectItem>
                <SelectItem value="Reserved">Reserved</SelectItem>
                <SelectItem value="Cleaning">Cleaning</SelectItem>
                <SelectItem value="Maintenance">Maintenance</SelectItem>
                <SelectItem value="Out_of_Service">Out of service</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}Update status
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
