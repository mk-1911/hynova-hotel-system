import { queryKeys } from "@/services/query-keys";
import { useState, type FormEvent, type ReactNode } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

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

type EntryDialogProps = {
  title: string;
  description: string;
  children: ReactNode;
  trigger?: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  loading: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function EntryDialog({
  title,
  description,
  children,
  trigger,
  onSubmit,
  loading,
  open,
  setOpen,
}: EntryDialogProps) {
  const { lang } = useI18n();

  return (
    <LocalizedTree lang={lang}>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!loading) setOpen(nextOpen);
        }}
      >
        <DialogTrigger asChild>
          {trigger ?? (
            <Button type="button">
              <Plus className="h-4 w-4" />
              {title}
            </Button>
          )}
        </DialogTrigger>

        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{title}</DialogTitle>

            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <form onSubmit={onSubmit} className="grid gap-4">
            {children}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </LocalizedTree>
  );
}

export function NewGuestDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    const fullName = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();

    if (!fullName || !phone) {
      toast.error("Name and phone number are required.");
      return;
    }

    setLoading(true);

    try {
      await guestService.create({
        full_name: fullName,
        email: email || undefined,
        phone,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.guests.all,
      });

      toast.success("Guest created successfully.");
      form.reset();
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create guest."));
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
      <Field
        label="Full name"
        name="name"
        placeholder="Enter guest's full name"
        autoComplete="name"
        required
      />

      <Field
        label="Email address"
        name="email"
        type="email"
        placeholder="guest@example.com"
        autoComplete="email"
      />

      <Field
        label="Phone number"
        name="phone"
        type="tel"
        placeholder="Enter phone number"
        autoComplete="tel"
        required
      />
    </EntryDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* New room type                                                              */
/* -------------------------------------------------------------------------- */

export function NewRoomTypeDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const queryClient = useQueryClient();
  const { user } = useSession();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    if (!user?.hotelId) {
      toast.error("Select a property before creating a room type.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    const name = String(data.get("name") ?? "").trim();
    const capacity = Number(data.get("capacity"));
    const baseRate = Number(data.get("base_rate"));
    const description = String(data.get("description") ?? "").trim();

    if (!name || !Number.isInteger(capacity) || capacity < 1) {
      toast.error("Enter a valid room type name and capacity.");
      return;
    }

    if (!Number.isFinite(baseRate) || baseRate <= 0) {
      toast.error("Enter a valid base rate.");
      return;
    }

    setLoading(true);

    try {
      await roomService.createRoomType({
        hotel_id: user.hotelId,
        name,
        capacity,
        base_rate: baseRate,
        description,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.roomTypes.all,
      });

      toast.success("Room type created successfully.");
      form.reset();
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create room type."));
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
      <Field label="Room type name" name="name" placeholder="e.g. Deluxe Double" required />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Guest capacity"
          name="capacity"
          type="number"
          min={1}
          step={1}
          defaultValue="2"
          required
        />

        <Field
          label="Base rate"
          name="base_rate"
          type="number"
          min={0.01}
          step="0.01"
          placeholder="0.00"
          required
        />
      </div>

      <Field label="Description" name="description" placeholder="Optional room type description" />
    </EntryDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* New room                                                                   */
/* -------------------------------------------------------------------------- */

export function NewRoomDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [typeId, setTypeId] = useState("");

  const queryClient = useQueryClient();
  const { user } = useSession();

  const types = useQuery({
    queryKey: queryKeys.roomTypes.forHotel(user?.hotelId),
    queryFn: () => roomService.types(),
    enabled: open && Boolean(user?.hotelId),
  });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    if (!user?.hotelId) {
      toast.error("Select a property before creating a room.");
      return;
    }

    if (!typeId) {
      toast.error("Choose a room type before saving.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    const roomNumber = String(data.get("room_number") ?? "").trim();

    const floorNumber = Number(data.get("floor_number"));

    if (!roomNumber) {
      toast.error("Enter a room number.");
      return;
    }

    if (!Number.isInteger(floorNumber) || floorNumber < 0) {
      toast.error("Enter a valid floor number.");
      return;
    }

    setLoading(true);

    try {
      await roomService.createRoom({
        hotel_id: user.hotelId,
        room_type_id: typeId,
        room_number: roomNumber,
        floor_number: floorNumber,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.rooms.all,
      });

      toast.success("Room created successfully.");

      form.reset();
      setTypeId("");
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create room."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <EntryDialog
      title="Add room"
      description="Add a room to the selected property."
      open={open}
      setOpen={(nextOpen) => {
        setOpen(nextOpen);

        if (!nextOpen) {
          setTypeId("");
        }
      }}
      loading={loading}
      onSubmit={submit}
    >
      <Field label="Room number" name="room_number" placeholder="e.g. 204" required />

      <Field
        label="Floor"
        name="floor_number"
        type="number"
        min={0}
        step={1}
        defaultValue="1"
        required
      />

      <div className="space-y-2">
        <Label>Room type</Label>

        <Select
          value={typeId}
          onValueChange={setTypeId}
          disabled={types.isLoading || types.isError}
        >
          <SelectTrigger>
            <SelectValue
              placeholder={types.isLoading ? "Loading room types…" : "Select a room type"}
            />
          </SelectTrigger>

          <SelectContent>
            {(types.data ?? []).map((type) => (
              <SelectItem key={type.id} value={type.id}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {types.isError && (
          <p className="text-xs text-destructive">
            Could not load room types. Close and reopen this dialog to retry.
          </p>
        )}

        {!types.isLoading && !types.isError && (types.data?.length ?? 0) === 0 && (
          <p className="text-xs text-muted-foreground">Create a room type before adding rooms.</p>
        )}
      </div>
    </EntryDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* New inventory item                                                         */
/* -------------------------------------------------------------------------- */

export function NewInventoryItemDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const queryClient = useQueryClient();
  const { user } = useSession();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    if (!user?.hotelId) {
      toast.error("Select a property before adding inventory.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    const name = String(data.get("name") ?? "").trim();
    const sku = String(data.get("sku") ?? "").trim();
    const unit = String(data.get("unit") ?? "").trim();
    const quantity = Number(data.get("quantity"));
    const minimumQuantity = Number(data.get("minimum_quantity"));
    const unitCost = Number(data.get("unit_cost"));
    const location = String(data.get("location") ?? "").trim();

    if (!name || !unit) {
      toast.error("Item name and unit are required.");
      return;
    }

    if (
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      !Number.isFinite(minimumQuantity) ||
      minimumQuantity < 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      toast.error("Enter valid inventory quantities and cost.");
      return;
    }

    setLoading(true);

    try {
      await inventoryService.create({
        name,
        sku: sku || undefined,
        unit,
        quantity,
        minimum_quantity: minimumQuantity,
        unit_cost: unitCost,
        location: location || undefined,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.inventory.all,
      });

      toast.success("Inventory item created successfully.");

      form.reset();
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not create inventory item."));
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
      <Field label="Item name" name="name" placeholder="e.g. Bed linen" required />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="SKU" name="sku" placeholder="Optional item code" />

        <Field
          label="Unit"
          name="unit"
          placeholder="e.g. piece, box, kg"
          defaultValue="unit"
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field
          label="Opening quantity"
          name="quantity"
          type="number"
          min={0}
          step="0.01"
          defaultValue="0"
          required
        />

        <Field
          label="Minimum stock"
          name="minimum_quantity"
          type="number"
          min={0}
          step="0.01"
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

      <Field label="Storage location" name="location" placeholder="e.g. Main store" />
    </EntryDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* New financial transaction                                                  */
/* -------------------------------------------------------------------------- */

export function NewTransactionDialog() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [kind, setKind] = useState<"Income" | "Expense">("Income");

  const queryClient = useQueryClient();
  const { user } = useSession();

  const today = (() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  })();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    if (!user?.hotelId) {
      toast.error("Select a property before recording a transaction.");
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);

    const description = String(data.get("description") ?? "").trim();

    const amount = Number(data.get("amount"));
    const currency = String(data.get("currency") ?? "EGP")
      .trim()
      .toUpperCase();

    const paymentMethod = String(data.get("method") ?? "").trim();

    const reference = String(data.get("reference") ?? "").trim();

    const transactionDate = String(data.get("date") ?? "");

    const notes = String(data.get("notes") ?? "").trim();

    if (!description) {
      toast.error("Enter a transaction description.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid transaction amount.");
      return;
    }

    if (!/^[A-Z]{3}$/.test(currency)) {
      toast.error("Enter a valid three-letter currency code.");
      return;
    }

    if (!transactionDate) {
      toast.error("Choose a transaction date.");
      return;
    }

    setLoading(true);

    try {
      await financeService.create({
        transaction_type: kind,
        description,
        amount,
        currency,
        payment_method: paymentMethod || undefined,
        reference_number: reference || undefined,
        transaction_date: transactionDate,
        notes: notes || undefined,
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.transactions.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all,
        }),
      ]);

      toast.success("Transaction recorded successfully.");

      form.reset();
      setKind("Income");
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not record transaction."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <EntryDialog
      title="Record transaction"
      description="Save an income or expense transaction to the hotel ledger."
      open={open}
      setOpen={(nextOpen) => {
        setOpen(nextOpen);

        if (!nextOpen) {
          setKind("Income");
        }
      }}
      loading={loading}
      onSubmit={submit}
    >
      <div className="space-y-2">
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

      <Field
        label="Description"
        name="description"
        placeholder="What is this transaction for?"
        required
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field
          label="Amount"
          name="amount"
          type="number"
          min={0.01}
          step="0.01"
          placeholder="0.00"
          required
        />

        <Field
          label="Currency"
          name="currency"
          defaultValue="EGP"
          maxLength={3}
          minLength={3}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Transaction date" name="date" type="date" defaultValue={today} required />

        <Field label="Payment method" name="method" placeholder="Cash, card, bank…" />
      </div>

      <Field label="Reference number" name="reference" placeholder="Optional reference" />

      <Field label="Notes" name="notes" placeholder="Additional details" />
    </EntryDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Stock movement                                                             */
/* -------------------------------------------------------------------------- */

export function StockMovementDialog({ item }: { item: InventoryItem }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const { lang } = useI18n();

  const [kind, setKind] = useState<"Stock_In" | "Stock_Out" | "Adjustment">("Stock_In");

  const queryClient = useQueryClient();
  const { user } = useSession();

  if (!user?.permissionCodes.includes("inventory.manage")) {
    return null;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    const quantity = Number(data.get("quantity"));
    const notes = String(data.get("notes") ?? "").trim();

    if (!Number.isFinite(quantity) || quantity <= 0) {
      toast.error("Enter a valid quantity greater than zero.");
      return;
    }

    setLoading(true);

    try {
      await inventoryService.createMovement(item.id, {
        movement_type: kind,
        quantity,
        notes: notes || undefined,
      });

      await queryClient.invalidateQueries({
        queryKey: queryKeys.inventory.all,
      });

      toast.success("Stock movement recorded successfully.");

      form.reset();
      setKind("Stock_In");
      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not record stock movement."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocalizedTree lang={lang}>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!loading) {
            setOpen(nextOpen);

            if (!nextOpen) {
              setKind("Stock_In");
            }
          }
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            Adjust stock
          </Button>
        </DialogTrigger>

        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Stock movement · {item.name}</DialogTitle>

            <DialogDescription>
              Current quantity: {item.stock} {item.unit}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} className="grid gap-4">
            <div className="space-y-2">
              <Label>Movement type</Label>

              <Select
                value={kind}
                onValueChange={(value) => setKind(value as "Stock_In" | "Stock_Out" | "Adjustment")}
              >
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

            <Field label="Notes" name="notes" placeholder="Reason for this movement" />

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Record movement
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </LocalizedTree>
  );
}

/* -------------------------------------------------------------------------- */
/* Room status                                                                */
/* -------------------------------------------------------------------------- */

type RoomStatus = "Available" | "Reserved" | "Maintenance" | "Cleaning" | "Out_of_Service";

function normalizeRoomStatus(status: string): RoomStatus {
  const normalized = status
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  switch (normalized) {
    case "reserved":
      return "Reserved";

    case "maintenance":
      return "Maintenance";

    case "cleaning":
      return "Cleaning";

    case "out_of_service":
      return "Out_of_Service";

    default:
      return "Available";
  }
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

  const { lang } = useI18n();
  const [status, setStatus] = useState<RoomStatus>(() => normalizeRoomStatus(currentStatus));

  const queryClient = useQueryClient();
  const { user } = useSession();

  if (!user?.permissionCodes.includes("rooms.manage")) {
    return null;
  }

  if (currentStatus.trim().toLowerCase() === "occupied") {
    return <span className="text-xs text-muted-foreground">Check-in managed</span>;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (loading) return;

    setLoading(true);

    try {
      await roomService.updateRoomStatus(roomId, status);

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.rooms.all,
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all,
        }),
      ]);

      toast.success(`Room ${roomNumber} status updated successfully.`);

      setOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update room status."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocalizedTree lang={lang}>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!loading) {
            setOpen(nextOpen);

            if (nextOpen) {
              setStatus(normalizeRoomStatus(currentStatus));
            }
          }
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm">
            Update status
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
            <div className="space-y-2">
              <Label>Operational status</Label>

              <Select value={status} onValueChange={(value) => setStatus(value as RoomStatus)}>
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

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Update status
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </LocalizedTree>
  );
}
