import { queryKeys } from "@/services/query-keys";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { Clock, Users, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { RoleGate } from "@/components/app/role-gate";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/lib/session";
import { hasPermissionCode } from "@/lib/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { guestService, tourService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { TourBooking, TourDeparture } from "@/services/types";

import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/tours")({
  head: pageHead("Tours", "Tour packages, departures and bookings."),
  component: () => (
    <RoleGate permission="tours">
      <Page />
    </RoleGate>
  ),
});

const depCols: Column<TourDeparture>[] = [
  {
    key: "date",
    header: "Date",
    sort: (d) => d.date,
    cell: (d) => (
      <span className="flex items-center gap-2">
        <CalendarDays className="h-4 w-4 text-gold" />
        {shortDate(d.date)}
      </span>
    ),
  },
  {
    key: "pkg",
    header: "Package",
    sort: (d) => d.packageName,
    cell: (d) => <span className="font-medium">{d.packageName}</span>,
  },
  { key: "guide", header: "Guide", cell: (d) => d.guide },
  {
    key: "load",
    header: "Seats",
    sort: (d) => d.booked / d.capacity,
    cell: (d) => (
      <div className="w-36">
        <p className="mb-1 text-xs tabular-nums">
          {d.booked} / {d.capacity}
        </p>
        <Progress value={(d.booked / d.capacity) * 100} className="h-1.5" />
      </div>
    ),
  },
  { key: "manage", header: "Manage", cell: (d) => <DepartureManagementAction departure={d} /> },
];
const bookCols: Column<TourBooking>[] = [
  {
    key: "guest",
    header: "Guest",
    sort: (b) => b.guestName,
    cell: (b) => <span className="font-medium">{b.guestName}</span>,
  },
  { key: "pkg", header: "Package", sort: (b) => b.packageName, cell: (b) => b.packageName },
  { key: "date", header: "Date", sort: (b) => b.date, cell: (b) => shortDate(b.date) },
  { key: "pax", header: "Guests", align: "end", cell: (b) => b.pax },
  {
    key: "total",
    header: "Total",
    align: "end",
    sort: (b) => b.total,
    cell: (b) => money(b.total),
  },
  { key: "status", header: "Status", cell: (b) => <BookingStatusAction booking={b} /> },
];

function DepartureManagementAction({ departure }: { departure: TourDeparture }) {
  const qc = useQueryClient();
  const [capacity, setCapacity] = useState(String(departure.capacity));
  const [price, setPrice] = useState(String(departure.pricePerPerson));
  const [busy, setBusy] = useState(false);
  return (
    <details className="min-w-36">
      <summary className="cursor-pointer text-xs font-medium text-primary">Manage</summary>
      <form
        className="mt-2 grid gap-2 rounded-md border bg-card p-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await tourService.updateDeparture(departure.id, {
              capacity: Number(capacity),
              price_per_person: Number(price),
            });
            await qc.invalidateQueries({ queryKey: queryKeys.tourDepartures.all });
          } catch (error) {
            window.alert(error instanceof Error ? error.message : "Could not update departure");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Label className="text-xs">Capacity</Label>
        <Input
          type="number"
          min={departure.booked}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
        />
        <Label className="text-xs">Price per person</Label>
        <Input
          type="number"
          min="0"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <Button size="sm" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </form>
    </details>
  );
}

function BookingStatusAction({ booking }: { booking: TourBooking }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const next =
    booking.status === "pending"
      ? "Confirmed"
      : booking.status === "confirmed"
        ? "Cancelled"
        : null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={booking.status} />
      {next && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await tourService.updateBookingStatus(booking.id, next);
              await qc.invalidateQueries({ queryKey: queryKeys.tourBookings.all });
            } catch (error) {
              window.alert(error instanceof Error ? error.message : "Could not update booking");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Saving…" : next}
        </Button>
      )}
      <details>
        <summary className="cursor-pointer text-xs font-medium text-primary">Edit guests</summary>
        <form
          className="mt-2 flex min-w-32 items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const persons = Number(form.get("persons_count"));
            setBusy(true);
            try {
              await tourService.updateBooking(booking.id, { persons_count: persons });
              await qc.invalidateQueries({ queryKey: queryKeys.tourBookings.all });
            } catch (error) {
              window.alert(error instanceof Error ? error.message : "Could not update booking");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Input
            name="persons_count"
            type="number"
            min="1"
            defaultValue={booking.pax}
            className="w-20"
          />
          <Button size="sm" type="submit" disabled={busy}>
            Save
          </Button>
        </form>
      </details>
    </div>
  );
}

function Page() {
  const qc = useQueryClient();
  const { user } = useSession();
  const { lang } = useI18n();
  const canManage = Boolean(user && hasPermissionCode(user, "tours.manage"));
  const [packageDraft, setPackageDraft] = useState({
    name: "",
    destination: "",
    duration_days: "1",
    base_price: "",
    description: "",
  });
  const [departureDraft, setDepartureDraft] = useState({
    tour_package_id: "",
    departure_date: "",
    return_date: "",
    capacity: "20",
    price_per_person: "",
  });
  const [bookingDraft, setBookingDraft] = useState({
    tour_departure_id: "",
    customer_id: "",
    booking_number: "",
    persons_count: "1",
  });
  const [saving, setSaving] = useState(false);
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.tourPackages.all }),
      qc.invalidateQueries({ queryKey: queryKeys.tourDepartures.all }),
      qc.invalidateQueries({ queryKey: queryKeys.tourBookings.all }),
    ]);
  };
  const pk = useQuery({
    queryKey: queryKeys.tourPackages.all,
    queryFn: () => tourService.packages(),
  });
  const dp = useQuery({
    queryKey: queryKeys.tourDepartures.all,
    queryFn: () => tourService.departures(),
  });
  const bk = useQuery({
    queryKey: queryKeys.tourBookings.all,
    queryFn: () => tourService.bookings(),
  });
  const guests = useQuery({
    queryKey: queryKeys.guests.all,
    queryFn: () => guestService.list(),
    enabled: canManage,
  });
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Experiences"
          title="Tours"
          description="Curated excursions — manage packages, scheduled departures and guest bookings."
        />
        <Tabs defaultValue="packages">
          <TabsList className="mb-5">
            <TabsTrigger value="packages">Packages</TabsTrigger>
            <TabsTrigger value="departures">Departures</TabsTrigger>
            <TabsTrigger value="bookings">Bookings</TabsTrigger>
          </TabsList>
          <TabsContent value="packages">
            {canManage && (
              <details className="mb-5 rounded-xl border bg-card p-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  Create tour package
                </summary>
                <form
                  className="mt-4 grid gap-3 sm:grid-cols-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaving(true);
                    try {
                      await tourService.createPackage({
                        name: packageDraft.name,
                        destination: packageDraft.destination,
                        duration_days: Number(packageDraft.duration_days),
                        base_price: Number(packageDraft.base_price),
                        description: packageDraft.description || undefined,
                      });
                      setPackageDraft({
                        name: "",
                        destination: "",
                        duration_days: "1",
                        base_price: "",
                        description: "",
                      });
                      await refresh();
                    } catch (error) {
                      window.alert(
                        error instanceof Error ? error.message : "Could not create package",
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <div className="space-y-1">
                    <Label>Package name</Label>
                    <Input
                      required
                      value={packageDraft.name}
                      onChange={(e) => setPackageDraft({ ...packageDraft, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Destination</Label>
                    <Input
                      required
                      value={packageDraft.destination}
                      onChange={(e) =>
                        setPackageDraft({ ...packageDraft, destination: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Duration (days)</Label>
                    <Input
                      required
                      type="number"
                      min="1"
                      value={packageDraft.duration_days}
                      onChange={(e) =>
                        setPackageDraft({ ...packageDraft, duration_days: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Base price</Label>
                    <Input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={packageDraft.base_price}
                      onChange={(e) =>
                        setPackageDraft({ ...packageDraft, base_price: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>Description</Label>
                    <Input
                      value={packageDraft.description}
                      onChange={(e) =>
                        setPackageDraft({ ...packageDraft, description: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? "Saving…" : "Create package"}
                    </Button>
                  </div>
                </form>
              </details>
            )}
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {pk.isLoading
                ? Array.from({ length: 6 }, (_, i) => (
                    <Skeleton key={i} className="h-52 rounded-xl" />
                  ))
                : pk.data?.map((p) => (
                    <article
                      key={p.id}
                      className="rounded-xl border bg-card p-6 shadow-card transition-all hover:-translate-y-0.5 hover:border-gold/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-2xl font-semibold">{p.name}</h3>
                        <span className="shrink-0 rounded-full border px-2.5 py-1 text-xs">
                          {p.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <Clock className="h-4 w-4" />
                          {p.duration}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Users className="h-4 w-4" />
                          {p.destination}
                        </span>
                      </div>
                      {p.description && (
                        <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                          {p.description}
                        </p>
                      )}
                      <div className="mt-6 flex items-end justify-between border-t pt-4">
                        <p className="font-display text-3xl font-semibold">
                          {money(p.price)}
                          <span className="text-sm font-normal text-muted-foreground">
                            {" "}
                            /person
                          </span>
                        </p>
                        {canManage && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                await tourService.updatePackage(p.id, {
                                  name: p.name,
                                  destination: p.destination || "Unknown",
                                  duration_days: Number.parseInt(p.duration, 10) || 1,
                                  base_price: p.price,
                                  description: p.description || undefined,
                                  is_active: !p.isActive,
                                });
                                await refresh();
                              } catch (error) {
                                window.alert(
                                  error instanceof Error
                                    ? error.message
                                    : "Could not update package",
                                );
                              }
                            }}
                          >
                            {p.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        )}
                      </div>
                    </article>
                  ))}
            </div>
          </TabsContent>
          <TabsContent value="departures">
            {canManage && (
              <details className="mb-5 rounded-xl border bg-card p-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  Schedule a departure
                </summary>
                <form
                  className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaving(true);
                    try {
                      await tourService.createDeparture({
                        tour_package_id: departureDraft.tour_package_id,
                        departure_date: departureDraft.departure_date,
                        return_date: departureDraft.return_date,
                        capacity: Number(departureDraft.capacity),
                        price_per_person: Number(departureDraft.price_per_person),
                      });
                      setDepartureDraft({
                        tour_package_id: "",
                        departure_date: "",
                        return_date: "",
                        capacity: "20",
                        price_per_person: "",
                      });
                      await refresh();
                    } catch (error) {
                      window.alert(
                        error instanceof Error ? error.message : "Could not schedule departure",
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <div className="space-y-1">
                    <Label>Package ID</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      required
                      value={departureDraft.tour_package_id}
                      onChange={(e) =>
                        setDepartureDraft({ ...departureDraft, tour_package_id: e.target.value })
                      }
                    >
                      <option value="">Select package</option>
                      {(pk.data ?? []).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Departure date</Label>
                    <Input
                      required
                      type="date"
                      value={departureDraft.departure_date}
                      onChange={(e) =>
                        setDepartureDraft({ ...departureDraft, departure_date: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Return date</Label>
                    <Input
                      required
                      type="date"
                      value={departureDraft.return_date}
                      onChange={(e) =>
                        setDepartureDraft({ ...departureDraft, return_date: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Capacity</Label>
                    <Input
                      required
                      type="number"
                      min="1"
                      value={departureDraft.capacity}
                      onChange={(e) =>
                        setDepartureDraft({ ...departureDraft, capacity: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Price per person</Label>
                    <Input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={departureDraft.price_per_person}
                      onChange={(e) =>
                        setDepartureDraft({ ...departureDraft, price_per_person: e.target.value })
                      }
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" disabled={saving}>
                      {saving ? "Saving…" : "Schedule departure"}
                    </Button>
                  </div>
                </form>
              </details>
            )}
            <DataTable
              rows={dp.data}
              loading={dp.isLoading}
              columns={depCols}
              rowKey={(d) => d.id}
              searchText={(d) => `${d.packageName} ${d.guide}`}
              mobileCard={(d) => (
                <div>
                  <p className="font-medium">{d.packageName}</p>
                  <p className="text-xs text-muted-foreground">
                    {shortDate(d.date)} · {d.guide} · {d.booked}/{d.capacity} seats
                  </p>
                </div>
              )}
            />
          </TabsContent>
          <TabsContent value="bookings">
            {canManage && (
              <details className="mb-5 rounded-xl border bg-card p-4">
                <summary className="cursor-pointer text-sm font-semibold">
                  Create tour booking
                </summary>
                <form
                  className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaving(true);
                    try {
                      await tourService.createBooking({
                        tour_departure_id: bookingDraft.tour_departure_id,
                        customer_id: bookingDraft.customer_id,
                        booking_number: bookingDraft.booking_number,
                        persons_count: Number(bookingDraft.persons_count),
                      });
                      setBookingDraft({
                        tour_departure_id: "",
                        customer_id: "",
                        booking_number: "",
                        persons_count: "1",
                      });
                      await refresh();
                    } catch (error) {
                      window.alert(
                        error instanceof Error ? error.message : "Could not create booking",
                      );
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <div className="space-y-1">
                    <Label>Departure</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      required
                      value={bookingDraft.tour_departure_id}
                      onChange={(e) =>
                        setBookingDraft({ ...bookingDraft, tour_departure_id: e.target.value })
                      }
                    >
                      <option value="">Select departure</option>
                      {(dp.data ?? []).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.packageName} · {d.date}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Guest</Label>
                    <select
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      required
                      value={bookingDraft.customer_id}
                      onChange={(e) =>
                        setBookingDraft({ ...bookingDraft, customer_id: e.target.value })
                      }
                    >
                      <option value="">Select guest</option>
                      {(guests.data ?? []).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} · {g.phone}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Booking reference</Label>
                    <Input
                      required
                      value={bookingDraft.booking_number}
                      onChange={(e) =>
                        setBookingDraft({ ...bookingDraft, booking_number: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Persons</Label>
                    <Input
                      required
                      type="number"
                      min="1"
                      value={bookingDraft.persons_count}
                      onChange={(e) =>
                        setBookingDraft({ ...bookingDraft, persons_count: e.target.value })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <Button type="submit" disabled={saving}>
                      {saving ? "Saving…" : "Create booking"}
                    </Button>
                  </div>
                </form>
              </details>
            )}
            <DataTable
              rows={bk.data}
              loading={bk.isLoading}
              columns={bookCols}
              rowKey={(b) => b.id}
              searchText={(b) => `${b.guestName} ${b.packageName}`}
              filters={[
                {
                  key: "s",
                  label: "Status",
                  options: [
                    "confirmed",
                    "pending",
                    "cancelled",
                    "completed",
                    "no_show",
                    "rejected",
                  ].map((s) => ({ value: s, label: s.replace("_", " ") })),
                  get: (b) => b.status,
                },
              ]}
              mobileCard={(b) => (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.guestName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {b.packageName} · {shortDate(b.date)}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              )}
            />
          </TabsContent>
        </Tabs>
      </>
    </LocalizedTree>
  );
}
