import { useState } from "react";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { ApiError } from "@/services/http";
import { guestService, reservationService, roomService } from "@/services/api";
import { useSession } from "@/lib/session";

const schema = z
  .object({
    guest: z.string().trim().min(2, "Guest name is required"),
    email: z.string().trim().email("Enter a valid email"),
    phone: z.string().trim().min(7, "Enter a valid phone number"),
    checkIn: z.string().min(1, "Choose an arrival date"),
    checkOut: z.string().min(1, "Choose a departure date"),
    roomType: z.string().min(1, "Choose a room type"),
    adults: z.coerce.number().int().min(1, "At least 1 adult").max(6, "Maximum 6"),
  })
  .refine((data) => !data.checkIn || !data.checkOut || data.checkOut > data.checkIn, {
    path: ["checkOut"],
    message: "Departure must be after arrival",
  });
type Input = z.input<typeof schema>;
type Output = z.output<typeof schema>;

export function NewReservationDialog({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { user } = useSession();
  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: { adults: 2, roomType: "" },
  });
  const localToday = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  })();
  const checkIn = useWatch({ control, name: "checkIn" });
  const checkOut = useWatch({ control, name: "checkOut" });
  const selectedType = useWatch({ control, name: "roomType" });
  const types = useQuery({
    queryKey: ["room-types", user?.hotelId],
    queryFn: roomService.types,
    enabled: open,
  });
  const guests = useQuery({
    queryKey: ["guests", user?.hotelId],
    queryFn: guestService.list,
    enabled: open,
  });
  const availability = useQuery({
    queryKey: ["availability", user?.hotelId, checkIn, checkOut],
    queryFn: () => roomService.availability(checkIn, checkOut),
    enabled: open && !!checkIn && !!checkOut && checkOut > checkIn,
  });
  const availableRooms = (availability.data ?? []).filter(
    (room: any) => room.is_available && room.room_type_id === selectedType,
  );

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      if (!user?.hotelId) throw new ApiError(400, "No hotel is selected for this account.");
      const room = availableRooms.find(
        (candidate: any) => Number(candidate.capacity) >= data.adults,
      );
      if (!room)
        throw new ApiError(
          409,
          "No available room of this type can accommodate the selected guests for these dates.",
        );
      const existing = (guests.data ?? []).find(
        (guest) => guest.email.toLowerCase() === data.email.toLowerCase(),
      );
      const customer = existing
        ? { id: existing.id }
        : await guestService.createOrFind({
            full_name: data.guest,
            email: data.email,
            phone: data.phone,
          });
      await reservationService.create({
        hotel_id: user.hotelId,
        customer_id: customer.id,
        check_in: data.checkIn,
        check_out: data.checkOut,
        rooms: [
          {
            room_id: room.room_id,
            nightly_rate: Number(room.base_rate),
            adults_count: data.adults,
            children_count: 0,
          },
        ],
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
      ]);
      toast.success("Reservation created", {
        description: `${data.guest} · ${room.room_number} · ${data.checkIn} → ${data.checkOut}`,
      });
      reset();
      setOpen(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not create reservation";
      setServerError(message);
      toast.error(message);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setServerError(null);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="h-4 w-4" />
            New reservation
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New reservation</DialogTitle>
          <DialogDescription>
            Choose dates and a genuinely available room. The booking is saved to Hotelix.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          {serverError && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {serverError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guest name" {...register("guest")} error={errors.guest?.message} />
            <Field
              label="Email"
              type="email"
              {...register("email")}
              error={errors.email?.message}
            />
            <Field label="Phone" type="tel" {...register("phone")} error={errors.phone?.message} />
            <Field
              label="Adults"
              type="number"
              min={1}
              max={6}
              {...register("adults")}
              error={errors.adults?.message}
            />
            <Field
              label="Arrival"
              type="date"
              min={localToday}
              {...register("checkIn")}
              error={errors.checkIn?.message}
            />
            <Field
              label="Departure"
              type="date"
              min={checkIn || localToday}
              {...register("checkOut")}
              error={errors.checkOut?.message}
            />
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Room type</Label>
              <Controller
                control={control}
                name="roomType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="h-11" aria-invalid={!!errors.roomType}>
                      <SelectValue
                        placeholder={types.isLoading ? "Loading room types…" : "Select a room type"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {(types.data ?? []).map((roomType) => (
                        <SelectItem key={roomType.id} value={roomType.id}>
                          {roomType.name} ·{" "}
                          <span className="font-numbers">{roomType.capacity} guests</span> ·{" "}
                          <span className="font-numbers">{roomType.baseRate.toLocaleString()}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.roomType && (
                <p className="text-xs text-destructive">{errors.roomType.message}</p>
              )}
              {checkIn && checkOut && checkOut > checkIn && selectedType && (
                <p className="text-xs text-muted-foreground">
                  {availability.isLoading ? (
                    "Checking room availability…"
                  ) : (
                    <span className="font-numbers">
                      {`${availableRooms.length} matching room(s) available for these dates`}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                isSubmitting || types.isLoading || guests.isLoading || availability.isFetching
              }
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Create reservation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
