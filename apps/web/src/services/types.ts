export type Role = "manager" | "receptionist";
export type Permission =
  | "dashboard"
  | "reservations"
  | "guests"
  | "rooms"
  | "finance"
  | "reports"
  | "settings"
  | "tours"
  | "inventory";
export type HotelOption = { id: string; name: string; branch_id: string };
export type SessionUser = {
  id: string;
  username: string;
  name: string;
  email: string;
  phoneNumber: string | null;
  role: Role;
  roleCode: string;
  permissions: Permission[];
  avatarUrl: string | null;
  organizationId: string | null;
  branchId: string | null;
  hotelId: string | null;
  hotelName: string | null;
  hotels: HotelOption[];
  permissionCodes: string[];
};

export type ReservationStatus =
  "confirmed" | "pending" | "checked_in" | "checked_out" | "cancelled" | "no_show";
export type Reservation = {
  id: string;
  code: string;
  guestId: string;
  guestName: string;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  total: number;
  status: ReservationStatus;
  source: string;
};
export type Guest = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  vip: boolean;
  stays: number;
  lastStay: string;
  spend: number;
};
export type RoomStatus = "available" | "occupied" | "cleaning" | "maintenance" | "reserved";
export type Room = {
  id: string;
  number: string;
  floor: number;
  type: string;
  typeId?: string | undefined;
  status: RoomStatus;
  rate: number;
  guestName?: string | undefined;
};
export type RoomType = {
  id: string;
  name: string;
  description: string;
  capacity: number;
  size: number;
  baseRate: number;
  count: number;
  amenities: string[];
};
export type AvailabilityRoom = {
  room_id: string;
  room_number: string;
  room_type_id: string;
  capacity: number | string;
  base_rate: number | string;
  is_available: boolean;
};
export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  stock: number;
  reorderAt: number;
  unit: string;
  unitCost: number;
};
export type Transaction = {
  id: string;
  date: string;
  description: string;
  category: string;
  method: string;
  amount: number;
  type: "income" | "expense";
};
export type TourPackage = {
  id: string;
  name: string;
  duration: string;
  price: number;
  capacity: number;
  rating: number;
  image?: string | undefined;
  destination?: string | undefined;
  description?: string | null | undefined;
  isActive?: boolean | undefined;
};
export type TourDeparture = {
  id: string;
  packageId: string;
  packageName: string;
  date: string;
  returnDate: string;
  guide: string;
  booked: number;
  capacity: number;
  pricePerPerson: number;
  status: string;
};
export type TourBooking = {
  id: string;
  guestName: string;
  packageName: string;
  date: string;
  pax: number;
  total: number;
  status: "confirmed" | "pending" | "cancelled" | "completed" | "no_show" | "rejected";
};
export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  targetPath?: string | null;
  kind: "reservation" | "checkin" | "system" | "finance";
};
export type Activity = { id: string; actor: string; action: string; target: string; time: string };
export type SearchResult = {
  id: string;
  kind: "guest" | "reservation" | "room" | "tour" | "finance";
  title: string;
  subtitle: string;
  to: string;
};
export type DashboardSummary = {
  occupancy: number;
  revenue: number;
  reservations: number;
  availableRooms: number;
  occupiedRooms: number;
  totalRooms: number;
  arrivals: number;
  departures: number;
  inHouse: number;
  pendingCheckIns: number;
  revenueSeries: { label: string; revenue: number }[];
  occupancySeries: { label: string; occupancy: number }[];
  asOfDate: string;
  hotelName: string;
  roomStatus: DashboardRoomStatusCount[];
  upcomingArrivals: DashboardUpcomingArrival[];
  recentReservations: DashboardRecentReservation[];
  recentTransactions: DashboardRecentTransaction[];
  bookingStatusDistribution: DashboardBookingDistribution[];
};

export type DashboardRoomStatusCount = {
  status: string;
  count: number;
};

export type DashboardUpcomingArrival = {
  reservation_id: string;
  booking_number: string;
  customer_name: string;
  check_in: string;
  check_out: string;
  status: "Pending" | "Confirmed";
  room_count: number;
  guest_count: number;
};

export type DashboardRecentReservation = {
  reservation_id: string;
  booking_number: string;
  customer_name: string;
  check_in: string;
  check_out: string;
  status: string;
  room_count: number;
  estimated_total: number | string;
};

export type DashboardRecentTransaction = {
  id: string;
  transaction_type: string;
  description: string;
  amount: number | string;
  currency: string;
  transaction_date: string;
  payment_method: string | null;
};

export type DashboardTrendPoint = {
  date: string;
  occupancy_rate: number | string;
  occupied_rooms: number | string;
  revenue: number | string;
  expenses: number | string;
};

export type DashboardBookingDistribution = {
  status: string;
  count: number;
};

/* ---------------------------------------------------------------------------
 * Backend-aligned records. These mirror the FastAPI/Pydantic schemas and are
 * used for detail views and mutations. List views keep the lighter UI types
 * above.
 * ------------------------------------------------------------------------- */

export type ReservationApiStatus =
  "Pending" | "Confirmed" | "Checked_In" | "Checked_Out" | "Cancelled" | "No_Show";

export type ReservationRoomLine = {
  id: string;
  reservation_id: string;
  room_id: string;
  hotel_id: string;
  room_number: string | null;
  room_type_name: string | null;
  room_status: string | null;
  nightly_rate: number | string;
  adults_count: number;
  children_count: number;
  created_at: string;
};

export type ReservationRecord = {
  id: string;
  organization_id: string;
  hotel_id: string;
  customer_id: string;
  booking_number: string;
  booking_date: string;
  check_in: string;
  check_out: string;
  status: ReservationApiStatus;
  created_by_id: string;
  actual_check_in_at: string | null;
  actual_check_out_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type ReservationDetail = ReservationRecord & {
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  rooms: ReservationRoomLine[];
};

export type RoomRackRoom = {
  id: string;
  hotel_id: string;
  room_type_id: string;
  room_number: string;
  floor_number: number;
  status: string;
  room_type_name: string;
  room_capacity: number;
  base_rate: number | string;
};

export type RoomRackReservation = {
  id: string;
  booking_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string | null;
  check_in: string;
  check_out: string;
  status: ReservationApiStatus;
  room_id: string;
  room_number: string;
};

export type RoomRack = {
  rooms: RoomRackRoom[];
  reservations: RoomRackReservation[];
};

export type CustomerRecord = {
  id: string;
  organization_id: string;
  full_name: string;
  email: string | null;
  phone: string;
  nationality: string | null;
  passport_number: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  stays: number;
  last_stay: string | null;
  lifetime_spend: number | string;
};

export type RoomRecord = {
  id: string;
  hotel_id: string;
  room_type_id: string;
  room_number: string;
  floor_number: number;
  status: string;
  created_at: string;
  updated_at: string;
};

export type RoomTypeRecord = {
  id: string;
  hotel_id: string;
  name: string;
  capacity: number;
  base_rate: number | string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
