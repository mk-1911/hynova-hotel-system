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
  "confirmed" | "pending" | "checked_in" | "checked_out" | "cancelled";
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
  typeId?: string;
  status: RoomStatus;
  rate: number;
  guestName?: string;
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
  categoryId?: string | null;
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
  image?: string;
  destination?: string;
  description?: string | null;
  isActive?: boolean;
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
  totalRooms: number;
  arrivals: number;
  departures: number;
  inHouse: number;
  pendingCheckIns: number;
  revenueSeries: { label: string; revenue: number; target: number }[];
  occupancySeries: { label: string; occupancy: number }[];
};
export type Invoice = {
  id: string;
  number: string;
  customerName: string;
  customerPhone: string;
  date: string;
  dueDate: string;
  total: number;
  paid: number;
  balance: number;
  status: string;
  currency: string;
};
export type Supplier = {
  id: string;
  name: string;
  code: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  active: boolean;
};
export type InvoiceLine = {
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  tax_rate?: number;
};
