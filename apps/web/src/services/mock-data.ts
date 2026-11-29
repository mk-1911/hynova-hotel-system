import type {
  Activity,
  Guest,
  InventoryItem,
  NotificationItem,
  Reservation,
  ReservationStatus,
  Room,
  RoomStatus,
  RoomType,
  TourBooking,
  TourDeparture,
  TourPackage,
  Transaction,
} from "./types";

// Deterministic pseudo-random so server and client render the same rows.
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
const r = rng(42);
const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
const iso = (offset: number) => {
  const d = new Date(Date.UTC(2026, 10, 27));
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

const first = [
  "Amelia",
  "Omar",
  "Layla",
  "James",
  "Sofia",
  "Karim",
  "Noor",
  "Lucas",
  "Yasmin",
  "Henry",
  "Mariam",
  "Elena",
  "Tariq",
  "Charlotte",
  "Hassan",
  "Isabella",
  "Zain",
  "Olivia",
  "Rami",
  "Victoria",
];
const last = [
  "Laurent",
  "Haddad",
  "Mansour",
  "Whitfield",
  "Rossi",
  "El-Sayed",
  "Farouk",
  "Moreau",
  "Nasser",
  "Ashford",
  "Kamal",
  "Petrova",
  "Aziz",
  "Bennett",
  "Saleh",
  "Conti",
];
const countries = [
  "United Kingdom",
  "Egypt",
  "UAE",
  "France",
  "Italy",
  "Saudi Arabia",
  "Germany",
  "United States",
  "Jordan",
  "Spain",
];

export const roomTypes: RoomType[] = [
  {
    id: "rt1",
    name: "Classic King",
    description: "Calm, refined room with a king bed and garden outlook.",
    capacity: 2,
    size: 32,
    baseRate: 220,
    count: 40,
    amenities: ["King bed", "Rain shower", "Nespresso", "Smart TV"],
  },
  {
    id: "rt2",
    name: "Deluxe Twin",
    description: "Two queen beds, generous lounge corner and city views.",
    capacity: 3,
    size: 38,
    baseRate: 260,
    count: 30,
    amenities: ["Two queens", "Bathtub", "Work desk", "Minibar"],
  },
  {
    id: "rt3",
    name: "Junior Suite",
    description: "Open-plan suite with separate seating and marble bath.",
    capacity: 3,
    size: 54,
    baseRate: 410,
    count: 18,
    amenities: ["Lounge", "Marble bath", "Club access", "Butler"],
  },
  {
    id: "rt4",
    name: "Sea View Suite",
    description: "Panoramic terrace suite overlooking the bay.",
    capacity: 4,
    size: 78,
    baseRate: 640,
    count: 8,
    amenities: ["Terrace", "Sea view", "Club access", "Butler"],
  },
  {
    id: "rt5",
    name: "Royal Penthouse",
    description: "Two-bedroom penthouse with private dining and plunge pool.",
    capacity: 6,
    size: 210,
    baseRate: 2400,
    count: 2,
    amenities: ["Plunge pool", "Private chef", "Chauffeur", "Butler"],
  },
];

export const guests: Guest[] = Array.from({ length: 48 }, (_, i) => {
  const name = `${pick(first)} ${pick(last)}`;
  return {
    id: `g${i + 1}`,
    name,
    email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@mail.com`,
    phone: `+${Math.floor(r() * 90 + 10)} ${Math.floor(r() * 900 + 100)} ${Math.floor(r() * 9000 + 1000)}`,
    country: pick(countries),
    vip: r() > 0.78,
    stays: Math.floor(r() * 12) + 1,
    lastStay: iso(-Math.floor(r() * 300)),
    spend: Math.round(r() * 24000 + 600),
  };
});

const statuses: ReservationStatus[] = [
  "confirmed",
  "confirmed",
  "pending",
  "checked_in",
  "checked_out",
  "cancelled",
];
const sources = ["Direct", "Booking.com", "Expedia", "Corporate", "Phone", "Agency"];

export const rooms: Room[] = Array.from({ length: 60 }, (_, i) => {
  const floor = Math.floor(i / 12) + 1;
  const t =
    i < 20
      ? roomTypes[0]!
      : i < 36
        ? roomTypes[1]!
        : i < 50
          ? roomTypes[2]!
          : i < 58
            ? roomTypes[3]!
            : roomTypes[4]!;
  const status = pick<RoomStatus>([
    "available",
    "available",
    "occupied",
    "occupied",
    "occupied",
    "cleaning",
    "reserved",
    "maintenance",
  ]);
  const room: Room = {
    id: `r${i + 1}`,
    number: `${floor}${String((i % 12) + 1).padStart(2, "0")}`,
    floor,
    type: t.name,
    status,
    rate: t.baseRate,
  };
  if (status === "occupied") room.guestName = pick(guests).name;
  return room;
});

export const reservations: Reservation[] = Array.from({ length: 64 }, (_, i) => {
  const g = pick(guests);
  const room = pick(rooms);
  const nights = Math.floor(r() * 6) + 1;
  const start = Math.floor(r() * 20) - 8;
  const status = i < 6 ? "confirmed" : i < 10 ? "checked_in" : pick(statuses);
  const checkIn = i < 6 ? iso(0) : i < 10 ? iso(-nights) : iso(start);
  const checkOut = i < 6 ? iso(nights) : i < 10 ? iso(0) : iso(start + nights);
  return {
    id: `res${i + 1}`,
    code: `HX-${(24810 + i * 7).toString()}`,
    guestId: g.id,
    guestName: g.name,
    roomNumber: room.number,
    roomType: room.type,
    checkIn,
    checkOut,
    nights,
    adults: Math.floor(r() * 3) + 1,
    total: room.rate * nights,
    status,
    source: pick(sources),
  };
});

export const inventory: InventoryItem[] = [
  ["Egyptian cotton bed linen", "Linen", "set"],
  ["Bath towels", "Linen", "pcs"],
  ["Bathrobes", "Linen", "pcs"],
  ["Amenity kit — Signature", "Guest amenities", "kits"],
  ["Slippers", "Guest amenities", "pairs"],
  ["Espresso capsules", "Minibar", "box"],
  ["Sparkling water 330ml", "Minibar", "btl"],
  ["Champagne — Brut", "Minibar", "btl"],
  ["Glass cleaner", "Cleaning", "L"],
  ["Floor polish", "Cleaning", "L"],
  ["LED bulbs E27", "Maintenance", "pcs"],
  ["HVAC filters", "Maintenance", "pcs"],
  ["Stationery set", "Front office", "set"],
  ["Key cards", "Front office", "pcs"],
  ["Hand soap refill", "Guest amenities", "L"],
].map(([name, category, unit], i) => {
  const reorderAt = Math.floor(r() * 40) + 20;
  return {
    id: `inv${i + 1}`,
    sku: `SKU-${1100 + i}`,
    name: name!,
    category: category!,
    unit: unit!,
    stock: Math.floor(r() * 180),
    reorderAt,
    unitCost: Math.round(r() * 60 + 2),
  };
});

const txCats = [
  ["Room revenue", "income"],
  ["F&B", "income"],
  ["Spa", "income"],
  ["Tours", "income"],
  ["Payroll", "expense"],
  ["Utilities", "expense"],
  ["Supplies", "expense"],
  ["Maintenance", "expense"],
] as const;
export const transactions: Transaction[] = Array.from({ length: 40 }, (_, i) => {
  const [category, type] = pick(txCats);
  return {
    id: `tx${i + 1}`,
    date: iso(-Math.floor(i / 2)),
    description: `${category} — ${type === "income" ? pick(guests).name : pick(["Vendor invoice", "Monthly settlement", "Service contract"])}`,
    category,
    method: pick(["Card", "Bank transfer", "Cash", "OTA payout"]),
    amount: Math.round(r() * (type === "income" ? 4800 : 3200) + 120),
    type,
  };
});

export const tourPackages: TourPackage[] = [
  {
    id: "tp1",
    name: "Desert Sunset Safari",
    duration: "6 hours",
    price: 185,
    capacity: 14,
    rating: 4.9,
  },
  {
    id: "tp2",
    name: "Old City Heritage Walk",
    duration: "3 hours",
    price: 75,
    capacity: 20,
    rating: 4.8,
  },
  {
    id: "tp3",
    name: "Private Yacht Cruise",
    duration: "4 hours",
    price: 640,
    capacity: 8,
    rating: 5.0,
  },
  {
    id: "tp4",
    name: "Coral Reef Snorkelling",
    duration: "5 hours",
    price: 140,
    capacity: 16,
    rating: 4.7,
  },
  {
    id: "tp5",
    name: "Culinary Market Tour",
    duration: "3.5 hours",
    price: 95,
    capacity: 12,
    rating: 4.8,
  },
  {
    id: "tp6",
    name: "Hot-Air Balloon Dawn",
    duration: "4 hours",
    price: 320,
    capacity: 10,
    rating: 4.9,
  },
];
export const tourDepartures: TourDeparture[] = Array.from({ length: 14 }, (_, i) => {
  const p = tourPackages[i % tourPackages.length]!;
  return {
    id: `td${i + 1}`,
    packageId: p.id,
    packageName: p.name,
    date: iso(Math.floor(i / 2)),
    returnDate: iso(Math.floor(i / 2) + 1),
    guide: pick(["Khaled N.", "Sara M.", "Youssef A.", "Lina F."]),
    booked: Math.floor(r() * p.capacity),
    capacity: p.capacity,
    pricePerPerson: p.price,
    status: "Scheduled",
  };
});
export const tourBookings: TourBooking[] = Array.from({ length: 22 }, (_, i) => {
  const p = pick(tourPackages);
  const pax = Math.floor(r() * 4) + 1;
  return {
    id: `tb${i + 1}`,
    guestName: pick(guests).name,
    packageName: p.name,
    date: iso(Math.floor(r() * 10)),
    pax,
    total: p.price * pax,
    status: pick(["confirmed", "confirmed", "pending", "cancelled"] as const),
  };
});

export const notifications: NotificationItem[] = [
  {
    id: "n1",
    title: "VIP arrival in 30 minutes",
    body: "Amelia Laurent — Sea View Suite 503. Champagne set requested.",
    time: "8 min ago",
    read: false,
    kind: "checkin",
  },
  {
    id: "n2",
    title: "New direct booking",
    body: "HX-24901 · Junior Suite · 4 nights · $1,640",
    time: "22 min ago",
    read: false,
    kind: "reservation",
  },
  {
    id: "n3",
    title: "Room 207 status updated",
    body: "Room status changed to available.",
    time: "41 min ago",
    read: false,
    kind: "system",
  },
  {
    id: "n4",
    title: "Night audit completed",
    body: "Daily revenue closed at $48,210 — 6% above forecast.",
    time: "6 h ago",
    read: true,
    kind: "finance",
  },
  {
    id: "n5",
    title: "Low stock: bath towels",
    body: "Stock fell below the reorder threshold.",
    time: "Yesterday",
    read: true,
    kind: "system",
  },
  {
    id: "n6",
    title: "Reservation cancelled",
    body: "HX-24855 cancelled by guest. Deposit refunded.",
    time: "Yesterday",
    read: true,
    kind: "reservation",
  },
  {
    id: "n7",
    title: "System update",
    body: "Channel manager sync improved. No action required.",
    time: "2 days ago",
    read: true,
    kind: "system",
  },
];

export const activities: Activity[] = [
  {
    id: "a1",
    actor: "Nadia (Front desk)",
    action: "checked in",
    target: "Omar Haddad · Room 312",
    time: "4 min ago",
  },
  {
    id: "a2",
    actor: "System",
    action: "received booking",
    target: "HX-24901 via Direct",
    time: "22 min ago",
  },
  {
    id: "a3",
    actor: "Linen",
    action: "cleared",
    target: "Rooms 204, 207, 211",
    time: "41 min ago",
  },
  {
    id: "a4",
    actor: "Youssef (Concierge)",
    action: "booked tour",
    target: "Private Yacht Cruise · 4 pax",
    time: "1 h ago",
  },
  {
    id: "a5",
    actor: "Nadia (Front desk)",
    action: "checked out",
    target: "Elena Petrova · Room 118",
    time: "2 h ago",
  },
  {
    id: "a6",
    actor: "Finance",
    action: "settled invoice",
    target: "Corporate — Aziz Holdings",
    time: "3 h ago",
  },
];

export const demoUsers = {
  manager: {
    id: "u1",
    name: "Mohamed Khaled",
    email: "manager@hotelix.com",
    role: "manager" as const,
    permissions: [],
  },
  receptionist: {
    id: "u2",
    name: "Nadia Farouk",
    email: "reception@hotelix.com",
    role: "receptionist" as const,
    permissions: ["tours" as const],
  },
};
