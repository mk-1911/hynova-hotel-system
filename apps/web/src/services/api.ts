/**
 * Service layer. Every function mirrors an expected FastAPI endpoint. With VITE_API_BASE_URL set the
 * calls go to the backend. Mock data is available only when VITE_USE_MOCKS=true.
 */
import { API_BASE_URL, API_V1_PREFIX, USE_MOCKS } from "./config";
import { delay, http, ApiError, buildQuery } from "./http";
import * as m from "./mock-data";
import type {
  DashboardSummary,
  SearchResult,
  SessionUser,
  Role,
  HotelOption,
  Reservation,
  Guest,
  Room,
  RoomType,
  AvailabilityRoom,
  InventoryItem,
  Transaction,
  NotificationItem,
  TourPackage,
  TourDeparture,
  TourBooking,
  ReservationApiStatus,
  ReservationDetail,
  ReservationRecord,
  RoomRack,
  CustomerRecord,
  RoomRecord,
  RoomTypeRecord,
} from "./types";

async function mockOr<T>(path: string, mock: () => T, init?: RequestInit): Promise<T> {
  if (!USE_MOCKS) return http<T>(path, init);
  await delay();
  return mock();
}
const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

type ApiUser = {
  id: string;
  username: string;
  email: string | null;
  first_name: string;
  last_name: string;
  phone?: string | null;
  avatar_url?: string | null;
  has_avatar?: boolean;
  role_code?: string | null;
  permissions?: string[];
  organization_id?: string;
  branch_id?: string | null;
};

/*
 * Raw response shapes returned by the FastAPI layer. Numbers arrive as strings
 * from psycopg in several endpoints, so numeric fields are typed as
 * `number | string` and narrowed with `Number()` at the mapping boundary.
 */
type DashboardMetrics = {
  total_rooms: number | string;
  available_rooms: number | string;
  occupied_rooms: number | string;
  reserved_rooms: number | string;
  cleaning_rooms: number | string;
  maintenance_rooms: number | string;
  out_of_service_rooms: number | string;
  operational_rooms: number | string;
  occupancy_rate: number | string;
  arrivals_today: number | string;
  departures_today: number | string;
  in_house_guests: number | string;
  upcoming_reservations_count: number | string;
  revenue_today: number | string;
  revenue_this_month: number | string;
  expenses_this_month: number | string;
  outstanding_balances: number | string;
  low_stock_count: number | string;
};
type OccupancyTrendPoint = {
  date: string;
  occupancy_rate: number | string;
  occupied_rooms: number | string;
  revenue: number | string;
  expenses: number | string;
};
type DashboardRecentReservation = {
  reservation_id: string;
  booking_number: string;
  customer_name: string;
  check_in: string;
  check_out: string;
  status: string;
  room_count: number;
  estimated_total: number | string;
};
type DashboardRecentTransaction = {
  id: string;
  transaction_type: string;
  description: string;
  amount: number | string;
  currency: string;
  transaction_date: string;
  payment_method: string | null;
};
type DashboardUpcomingArrival = {
  reservation_id: string;
  booking_number: string;
  customer_name: string;
  check_in: string;
  check_out: string;
  status: "Pending" | "Confirmed";
  room_count: number;
  guest_count: number;
};
type DashboardRoomStatus = { status: string; count: number };
type DashboardBookingDistribution = { status: string; count: number };
type DashboardResponse = {
  hotel_id?: string;
  hotel_name?: string;
  as_of_date?: string;
  date_from?: string;
  date_to?: string;
  metrics: DashboardMetrics;
  room_status?: DashboardRoomStatus[];
  upcoming_arrivals?: DashboardUpcomingArrival[];
  recent_reservations?: DashboardRecentReservation[];
  recent_transactions?: DashboardRecentTransaction[];
  occupancy_trends?: OccupancyTrendPoint[];
  booking_status_distribution?: DashboardBookingDistribution[];
};

type ReservationRow = {
  id: string;
  booking_number: string;
  customer_id: string;
  customer_name?: string | null;
  check_in: string;
  check_out: string;
  status: string;
  estimated_total?: number | string | null;
};
type CustomerRow = {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  nationality?: string | null;
  stays?: number | string | null;
  last_stay?: string | null;
  lifetime_spend?: number | string | null;
};
type RoomRow = {
  id: string;
  room_number: string;
  floor_number: number | string;
  room_type_name?: string | null;
  room_type_id?: string;
  status: string;
  base_rate?: number | string | null;
};
type RoomTypeRow = {
  id: string;
  name: string;
  description?: string | null;
  capacity: number | string;
  base_rate: number | string;
};
type InventoryRow = {
  id: string;
  sku?: string | null;
  name: string;
  category_name?: string | null;
  quantity: number | string;
  minimum_quantity: number | string;
  unit: string;
  unit_cost?: number | string | null;
};
type FinanceTransactionRow = {
  id: string;
  transaction_date: string;
  description: string;
  category_name?: string | null;
  payment_method?: string | null;
  amount: number | string;
  transaction_type: string;
};
type ReportsOverview = {
  date_from?: string;
  date_to?: string;
  total_income?: number | string;
  total_expenses?: number | string;
  net_profit?: number | string;
  low_stock_items?: number | string;
  inventory_items?: number | string;
  total_reservations?: number | string;
  arrivals_count?: number | string;
  departures_count?: number | string;
  active_guests?: number | string;
};
type TourPackageRow = {
  id: string;
  name: string;
  duration_days: number | string;
  base_price: number | string;
  destination?: string | null;
  description?: string | null;
  is_active?: boolean;
};
type TourDepartureRow = {
  id: string;
  tour_package_id: string;
  package_name: string;
  departure_date: string;
  return_date: string;
  booked: number | string;
  capacity: number | string;
  price_per_person: number | string;
  status: string;
};
type TourBookingRow = {
  id: string;
  guest_name: string;
  package_name: string;
  departure_date: string;
  persons_count: number | string;
  total_amount: number | string;
  status: string;
};
type NotificationRow = {
  id: string;
  title: string;
  subtitle?: string | null;
  created_at: string;
  is_read: boolean;
  target_path?: string | null;
  type: string;
};
type ProductRow = {
  id: string;
  name: string;
  sku?: string | null;
  unit: string;
  minimum_stock?: number | string | null;
};
type WarehouseRow = { id: string; name: string; location?: string | null; is_active: boolean };
type WarehouseStockRow = {
  product_id: string;
  name: string;
  sku?: string | null;
  quantity: number;
  unit: string;
};
type StaffMemberRow = {
  membership_id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  username?: string | null;
  role_code: string;
  role_name: string;
};
type StaffInvitationRow = {
  id: string;
  invited_email: string;
  role_name: string;
  accepted_at?: string | null;
  expires_at: string;
};
type SearchGuestRow = {
  id: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
};
type SearchReservationRow = { id: string; booking_number: string; customer_name: string };
type SearchRoomRow = { id: string; room_number: string; status: string };
type SearchTourRow = {
  id: string;
  name: string;
  destination?: string | null;
  next_departure?: string | null;
};
type SearchFinanceRow = {
  id: string;
  reference_number?: string | null;
  description: string;
  category_name?: string | null;
  transaction_type: string;
  amount: number | string;
};
type SearchResponse = {
  guests?: SearchGuestRow[];
  reservations?: SearchReservationRow[];
  rooms?: SearchRoomRow[];
  tours?: SearchTourRow[];
  finance?: SearchFinanceRow[];
};
type CustomerReservationRow = {
  id: string;
  hotel_id: string;
  hotel_name: string;
  booking_number: string;
  booking_date: string;
  check_in: string;
  check_out: string;
  status: string;
  room_count: number;
  estimated_total: number | string;
};

/* Query parameters accepted by list endpoints. All fields are optional so
 * existing zero-argument call sites keep working. */
export type ReservationListParams = {
  status?: ReservationApiStatus | undefined;
  checkInFrom?: string | undefined;
  checkInTo?: string | undefined;
  search?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};
export type GuestListParams = {
  search?: string | undefined;
  activeOnly?: boolean | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};
export type RoomListParams = {
  status?: string | undefined;
  roomTypeId?: string | undefined;
};
export type TransactionListParams = {
  type?: "Income" | "Expense" | undefined;
  categoryId?: string | undefined;
  search?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};
export type InventoryListParams = {
  search?: string | undefined;
  lowStockOnly?: boolean | undefined;
  activeOnly?: boolean | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};
export type ReportPeriod = {
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
};
export type NotificationListParams = {
  unreadOnly?: boolean | undefined;
  limit?: number | undefined;
};

function mapUser(raw: ApiUser, hotels: HotelOption[]): SessionUser {
  const codes = raw.permissions ?? [];
  const roleCode = (raw.role_code ?? "manager").toLowerCase();
  const role: Role =
    roleCode.includes("reception") || roleCode.includes("front_desk") ? "receptionist" : "manager";
  const permissions: SessionUser["permissions"] = [];
  if (codes.includes("dashboard.view")) permissions.push("dashboard");
  if (codes.includes("reservations.view")) permissions.push("reservations");
  if (codes.includes("guests.view")) permissions.push("guests");
  if (codes.includes("rooms.view")) permissions.push("rooms");
  if (
    codes.some(
      (p) => p.startsWith("finance.") || p.startsWith("accounting.") || p.startsWith("billing."),
    )
  )
    permissions.push("finance");
  if (codes.some((p) => p.startsWith("reports."))) permissions.push("reports");
  if (codes.some((p) => p.startsWith("settings."))) permissions.push("settings");
  if (codes.some((p) => p.startsWith("tours."))) permissions.push("tours");
  if (codes.some((p) => p.startsWith("inventory."))) permissions.push("inventory");
  const savedHotel =
    typeof window !== "undefined" ? window.localStorage.getItem("hx-hotel-id") : null;
  const selectedHotel = hotels.find((hotel) => hotel.id === savedHotel) ?? hotels[0];
  if (selectedHotel && typeof window !== "undefined")
    window.localStorage.setItem("hx-hotel-id", selectedHotel.id);
  return {
    id: raw.id,
    username: raw.username,
    name: `${raw.first_name} ${raw.last_name}`.trim(),
    email: raw.email ?? "",
    phoneNumber: raw.phone ?? null,
    role,
    roleCode,
    permissions,
    avatarUrl:
      raw.has_avatar && API_BASE_URL
        ? `${API_BASE_URL}${API_V1_PREFIX}/auth/me/avatar`
        : (raw.avatar_url ?? null),
    organizationId: raw.organization_id ?? null,
    branchId: raw.branch_id ?? null,
    hotelId: selectedHotel?.id ?? null,
    hotelName: selectedHotel?.name ?? null,
    hotels,
    permissionCodes: codes,
  };
}

export const authService = {
  login: async (identifier: string, password: string) => {
    if (USE_MOCKS) {
      await delay(500);
      if (password.length < 6) throw new ApiError(401, "Incorrect demo credentials.");
      return {
        authenticated: false,
        challenge_required: true,
        challenge_id: "hotelix-demo-challenge",
      };
    }
    return http<{ authenticated: boolean; challenge_required: boolean; challenge_id: string }>(
      "/auth/login",
      post({ identifier, password }),
    );
  },
  me: async (): Promise<SessionUser> => {
    if (USE_MOCKS) throw new ApiError(401, "Demo mode has no persistent session.");
    const [raw, hotels] = await Promise.all([
      http<ApiUser>("/auth/me"),
      http<HotelOption[]>("/hotels"),
    ]);
    return mapUser(raw, hotels);
  },
  verifyOtp: async (challengeId: string, code: string): Promise<SessionUser> => {
    if (USE_MOCKS) {
      await delay(400);
      if (challengeId !== "hotelix-demo-challenge" || code !== "123456")
        throw new ApiError(400, "Invalid demo verification code.");
      return {
        id: "demo-manager",
        username: "demo",
        name: "Hotelix Demo Manager",
        email: "demo@hotelix.test",
        phoneNumber: null,
        avatarUrl: null,
        organizationId: null,
        branchId: null,
        role: "manager",
        roleCode: "owner",
        permissions: [
          "dashboard",
          "reservations",
          "guests",
          "rooms",
          "finance",
          "reports",
          "settings",
          "tours",
          "inventory",
        ],
        permissionCodes: [
          "accounting.view",
          "accounting.manage",
          "reports.view",
          "settings.view",
          "settings.manage",
          "roles.manage",
          "tours.view",
          "inventory.view",
          "inventory.manage",
        ],
        hotels: [{ id: "demo-hotel", name: "Demo Hotel", branch_id: "demo-branch" }],
        hotelId: "demo-hotel",
        hotelName: "Demo Hotel",
      };
    }
    await http<{ authenticated: boolean }>(
      "/auth/verify-otp",
      post({ challenge_id: challengeId, code }),
    );
    return authService.me();
  },
  register: (data: {
    organization_name: string;
    organization_phone: string;
    hotel_name: string;
    branch_name: string;
    first_name: string;
    last_name: string;
    username: string;
    email: string;
    password: string;
  }) =>
    http<{ message: string; organization_id: string; user_id: string }>(
      "/auth/register",
      post(data),
    ),
  forgotPassword: (email: string) =>
    http<{ message: string }>("/password-reset/request", post({ email })),
  resetPassword: (token: string, newPassword: string) =>
    http<{ message: string }>(
      "/password-reset/complete",
      post({ token, new_password: newPassword }),
    ),
  changePassword: (currentPassword: string, newPassword: string) =>
    http<void>(
      "/auth/change-password",
      post({ current_password: currentPassword, new_password: newPassword }),
    ),
  updateProfile: async (data: { first_name: string; last_name: string }) => {
    await http<ApiUser>("/auth/me", { method: "PATCH", body: JSON.stringify(data) });
    return authService.me();
  },
  requestEmailChange: (currentPassword: string, newEmail: string) =>
    http<{ challenge_id: string; expires_in_seconds: number; message: string }>(
      "/auth/me/email-change/request",
      post({ current_password: currentPassword, new_email: newEmail }),
    ),
  verifyEmailChange: async (challengeId: string, code: string) => {
    await http("/auth/me/email-change/verify", post({ challenge_id: challengeId, code }));
    return authService.me();
  },
  requestUsernameChange: (currentPassword: string, newUsername: string) =>
    http<{ challenge_id: string; expires_in_seconds: number; message: string }>(
      "/auth/me/username-change/request",
      post({ current_password: currentPassword, new_value: newUsername }),
    ),
  verifyUsernameChange: async (challengeId: string, code: string) => {
    await http("/auth/me/username-change/verify", post({ challenge_id: challengeId, code }));
    return authService.me();
  },
  requestPhoneChange: (currentPassword: string, newPhone: string) =>
    http<{ challenge_id: string; expires_in_seconds: number; message: string }>(
      "/auth/me/phone-change/request",
      post({ current_password: currentPassword, new_value: newPhone }),
    ),
  verifyPhoneChange: async (challengeId: string, code: string) => {
    await http("/auth/me/phone-change/verify", post({ challenge_id: challengeId, code }));
    return authService.me();
  },
  sessions: () =>
    http<
      Array<{
        id: string;
        created_at: string;
        last_seen_at: string;
        expires_at: string;
        ip_address: string | null;
        user_agent: string | null;
        is_current: boolean;
      }>
    >("/auth/sessions"),
  revokeSession: (id: string) =>
    http<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  uploadAvatar: async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    await http<ApiUser>("/auth/me/avatar", { method: "POST", body });
    return authService.me();
  },
  deleteAvatar: async () => {
    await http<ApiUser>("/auth/me/avatar", { method: "DELETE" });
    return authService.me();
  },
  logout: () => (USE_MOCKS ? Promise.resolve() : http<void>("/auth/logout", { method: "POST" })),
};

function selectedHotelId(): string {
  const id = typeof window !== "undefined" ? window.localStorage.getItem("hx-hotel-id") : null;
  if (!id) throw new ApiError(400, "No hotel is selected for this account.");
  return id;
}
const hotelPath = (suffix: string) => `/hotels/${encodeURIComponent(selectedHotelId())}${suffix}`;
const dateLabel = (value: string) => (value ? new Date(value).toLocaleDateString() : "");
const statusKey = (value: string): string => value.toLowerCase();

export const hotelService = {
  list: async () =>
    USE_MOCKS ? (await delay(), [] as HotelOption[]) : http<HotelOption[]>("/hotels"),
  switch: (id: string) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("hx-hotel-id", id);
      window.localStorage.removeItem("hx-currency");
    }
  },
};

export const dashboardService = {
  summary: async (): Promise<DashboardSummary> => {
    if (USE_MOCKS)
      return mockOr("/dashboard/summary", () => {
        const occupied = m.rooms.filter((room) => room.status === "occupied").length;
        const months = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
        const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        return {
          occupancy: Math.round((occupied / m.rooms.length) * 100),
          revenue: 486250,
          reservations: m.reservations.length,
          availableRooms: m.rooms.filter((room) => room.status === "available").length,
          occupiedRooms: occupied,
          totalRooms: m.rooms.length,
          arrivals: 12,
          departures: 14,
          inHouse: occupied,
          pendingCheckIns: 9,
          revenueSeries: months.map((label) => ({ label, revenue: 0 })),
          occupancySeries: days.map((label) => ({ label, occupancy: 0 })),
          asOfDate: new Date().toISOString().slice(0, 10),
          hotelName: "Demo Hotel",
          roomStatus: [],
          upcomingArrivals: [],
          recentReservations: [],
          recentTransactions: [],
          bookingStatusDistribution: [],
        };
      });
    const raw = await http<DashboardResponse>(hotelPath("/dashboard"));
    const metrics = raw.metrics;
    const trends = raw.occupancy_trends ?? [];
    const asOfDate = raw.as_of_date ?? new Date().toISOString().slice(0, 10);
    const today = String(asOfDate).slice(0, 10);
    return {
      occupancy: Number(metrics.occupancy_rate),
      revenue: Number(metrics.revenue_this_month),
      reservations: Number(metrics.upcoming_reservations_count),
      availableRooms: Number(metrics.available_rooms),
      occupiedRooms: Number(metrics.occupied_rooms),
      totalRooms: Number(metrics.total_rooms),
      arrivals: Number(metrics.arrivals_today),
      departures: Number(metrics.departures_today),
      inHouse: Number(metrics.in_house_guests),
      pendingCheckIns: Number(metrics.arrivals_today),
      revenueSeries: trends.map((point) => ({
        label: String(point.date),
        revenue: Number(point.revenue),
      })),
      occupancySeries: trends.map((point) => ({
        label: String(point.date),
        occupancy: Number(point.occupancy_rate),
      })),
      asOfDate: today,
      hotelName: raw.hotel_name ?? "",
      roomStatus: raw.room_status ?? [],
      upcomingArrivals: raw.upcoming_arrivals ?? [],
      recentReservations: raw.recent_reservations ?? [],
      recentTransactions: raw.recent_transactions ?? [],
      bookingStatusDistribution: raw.booking_status_distribution ?? [],
    };
  },
  activity: async () => {
    if (USE_MOCKS) return mockOr("/dashboard/activity", () => m.activities);
    const raw = await http<DashboardResponse>(hotelPath("/dashboard"));
    return [
      ...(raw.recent_reservations ?? []).map((row) => ({
        id: row.reservation_id,
        actor: row.customer_name,
        action: "Reservation",
        target: row.booking_number,
        time: dateLabel(row.check_in),
      })),
      ...(raw.recent_transactions ?? []).map((row) => ({
        id: row.id,
        actor: "Finance",
        action: row.transaction_type,
        target: row.description,
        time: dateLabel(row.transaction_date),
      })),
    ];
  },
};

export const reservationService = {
  list: async (params: ReservationListParams = {}): Promise<Reservation[]> => {
    if (USE_MOCKS) return mockOr("/reservations", () => m.reservations);
    const query = buildQuery({
      status: params.status,
      check_in_from: params.checkInFrom,
      check_in_to: params.checkInTo,
      search: params.search,
      limit: params.limit ?? 100,
      offset: params.offset ?? 0,
    });
    const rows = await http<ReservationRow[]>(hotelPath(`/reservations${query}`));
    return rows.map((row) => ({
      id: row.id,
      code: row.booking_number,
      guestId: row.customer_id,
      guestName: row.customer_name ?? "Guest",
      roomNumber: "—",
      roomType: "—",
      checkIn: String(row.check_in),
      checkOut: String(row.check_out),
      nights: Math.max(
        1,
        Math.round(
          (new Date(row.check_out).getTime() - new Date(row.check_in).getTime()) / 86400000,
        ),
      ),
      adults: 1,
      total: Number(row.estimated_total ?? 0),
      status: statusKey(row.status) as Reservation["status"],
      source: "Direct",
    }));
  },
  get: (id: string) =>
    http<ReservationDetail>(
      `/reservations/${encodeURIComponent(id)}${buildQuery({ hotel_id: selectedHotelId() })}`,
    ),
  roomRack: (dateFrom: string, dateTo: string) =>
    http<RoomRack>(
      `${hotelPath("/room-rack")}${buildQuery({ date_from: dateFrom, date_to: dateTo })}`,
    ),
  create: (payload: {
    hotel_id: string;
    customer_id: string;
    check_in: string;
    check_out: string;
    rooms: Array<{
      room_id: string;
      nightly_rate: number;
      adults_count: number;
      children_count: number;
    }>;
  }) => http<ReservationRecord>("/reservations", { method: "POST", body: JSON.stringify(payload) }),
  update: (
    id: string,
    payload: { check_in?: string | undefined; check_out?: string | undefined },
  ) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  checkIn: (id: string) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}/check-in${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "POST" },
    ),
  checkOut: (id: string) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}/check-out${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "POST" },
    ),
  confirm: (id: string) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}/confirm${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "POST" },
    ),
  cancel: (id: string, reason?: string) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}/cancel${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "POST", body: JSON.stringify({ reason }) },
    ),
  noShow: (id: string) =>
    http<ReservationRecord>(
      `/reservations/${encodeURIComponent(id)}/no-show${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "POST" },
    ),
};
export const guestService = {
  list: async (params: GuestListParams = {}): Promise<Guest[]> => {
    if (USE_MOCKS) return mockOr("/guests", () => m.guests);
    const query = buildQuery({
      search: params.search,
      active_only: params.activeOnly ?? true,
      limit: params.limit ?? 100,
      offset: params.offset ?? 0,
    });
    const rows = await http<CustomerRow[]>(`/customers${query}`);
    return rows.map((row) => ({
      id: row.id,
      name: row.full_name,
      email: row.email ?? "",
      phone: row.phone ?? "",
      country: row.nationality ?? "—",
      vip: false,
      stays: Number(row.stays ?? 0),
      lastStay: row.last_stay ? String(row.last_stay) : "",
      spend: Number(row.lifetime_spend ?? 0),
    }));
  },
  get: (id: string) => http<CustomerRecord>(`/customers/${encodeURIComponent(id)}`),
  update: (
    id: string,
    payload: {
      full_name?: string | undefined;
      email?: string | null | undefined;
      phone?: string | undefined;
      nationality?: string | null | undefined;
      passport_number?: string | null | undefined;
      is_active?: boolean | undefined;
    },
  ) =>
    http<CustomerRecord>(`/customers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deactivate: (id: string) =>
    http<CustomerRecord>(`/customers/${encodeURIComponent(id)}`, { method: "DELETE" }),
  reservations: (id: string) =>
    http<CustomerReservationRow[]>(`/customers/${encodeURIComponent(id)}/reservations`),
  create: (payload: { full_name: string; email?: string | undefined; phone: string }) =>
    http<CustomerRow>("/customers", { method: "POST", body: JSON.stringify(payload) }),
  createOrFind: async (payload: {
    full_name: string;
    email?: string | undefined;
    phone: string;
  }) => {
    const matches = await http<Array<{ customer: { id: string }; reasons: string[] }>>(
      "/customers/check-duplicates",
      { method: "POST", body: JSON.stringify(payload) },
    );
    const exactEmail = matches.find((match) => match.reasons.includes("email"));
    if (exactEmail) return exactEmail.customer;
    if (matches.length)
      throw new ApiError(
        409,
        "A guest with this phone number or passport already exists. Find the existing guest record before creating a reservation.",
      );
    return guestService.create(payload);
  },
};
export const roomService = {
  list: async (params: RoomListParams = {}): Promise<Room[]> => {
    if (USE_MOCKS) return mockOr("/rooms", () => m.rooms);
    const query = buildQuery({ status: params.status, room_type_id: params.roomTypeId });
    const rows = await http<RoomRow[]>(hotelPath(`/rooms${query}`));
    return rows.map((row) => ({
      id: row.id,
      number: row.room_number,
      floor: Number(row.floor_number),
      type: row.room_type_name ?? "Room",
      typeId: row.room_type_id,
      status: (String(row.status).toLowerCase() === "out_of_service"
        ? "maintenance"
        : String(row.status).toLowerCase()) as Room["status"],
      rate: Number(row.base_rate ?? 0),
    }));
  },
  types: async (): Promise<RoomType[]> => {
    if (USE_MOCKS) return mockOr("/room-types", () => m.roomTypes);
    const rows = await http<RoomTypeRow[]>(hotelPath("/room-types"));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      capacity: Number(row.capacity),
      size: 0,
      baseRate: Number(row.base_rate),
      count: 0,
      amenities: [],
    }));
  },
  availability: async (checkIn: string, checkOut: string) =>
    http<AvailabilityRoom[]>(
      `${hotelPath("/availability")}?check_in=${encodeURIComponent(checkIn)}&check_out=${encodeURIComponent(checkOut)}`,
    ),
  createRoomType: (payload: {
    hotel_id: string;
    name: string;
    capacity: number;
    base_rate: number;
    description?: string | undefined;
  }) => http<RoomTypeRecord>("/room-types", { method: "POST", body: JSON.stringify(payload) }),
  createRoom: (payload: {
    hotel_id: string;
    room_type_id: string;
    room_number: string;
    floor_number: number;
  }) => http<RoomRecord>("/rooms", { method: "POST", body: JSON.stringify(payload) }),
  update: (
    roomId: string,
    payload: {
      room_type_id?: string | undefined;
      room_number?: string | undefined;
      floor_number?: number | undefined;
      status?: "Available" | "Reserved" | "Maintenance" | "Cleaning" | "Out_of_Service" | undefined;
    },
  ) =>
    http<RoomRecord>(
      `/rooms/${encodeURIComponent(roomId)}${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  updateRoomStatus: (
    roomId: string,
    status: "Available" | "Reserved" | "Maintenance" | "Cleaning" | "Out_of_Service",
  ) =>
    http<RoomRecord>(
      `/rooms/${encodeURIComponent(roomId)}${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "PATCH", body: JSON.stringify({ status }) },
    ),
  updateType: (
    roomTypeId: string,
    payload: {
      name?: string | undefined;
      capacity?: number | undefined;
      base_rate?: number | undefined;
      description?: string | null | undefined;
      is_active?: boolean | undefined;
    },
  ) =>
    http<RoomTypeRecord>(
      `/room-types/${encodeURIComponent(roomTypeId)}${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  deleteType: (roomTypeId: string) =>
    http<RoomTypeRecord>(
      `/room-types/${encodeURIComponent(roomTypeId)}${buildQuery({ hotel_id: selectedHotelId() })}`,
      { method: "DELETE" },
    ),
};
export const inventoryService = {
  products: () => http<ProductRow[]>("/products"),
  createProduct: (payload: {
    name: string;
    sku?: string | undefined;
    unit: string;
    minimum_stock: number;
  }) => http<unknown>("/products", post(payload)),
  warehouses: () => http<WarehouseRow[]>("/warehouses"),
  createWarehouse: (payload: {
    name: string;
    branch_id?: string | undefined;
    location?: string | undefined;
  }) => http<unknown>("/warehouses", post(payload)),
  updateWarehouse: (
    id: string,
    payload: {
      name?: string | undefined;
      location?: string | undefined;
      is_active?: boolean | undefined;
    },
  ) =>
    http<unknown>(`/warehouses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  warehouseStock: (id: string) =>
    http<WarehouseStockRow[]>(`/warehouses/${encodeURIComponent(id)}/stock`),
  createWarehouseMovement: (
    id: string,
    payload: {
      product_id: string;
      movement_type: string;
      quantity: number;
      reference_number?: number | undefined;
    },
  ) => http<unknown>(`/warehouses/${encodeURIComponent(id)}/movements`, post(payload)),
  list: async (params: InventoryListParams = {}): Promise<InventoryItem[]> => {
    if (USE_MOCKS) return mockOr("/inventory", () => m.inventory);
    const query = buildQuery({
      search: params.search,
      low_stock_only: params.lowStockOnly ?? false,
      active_only: params.activeOnly ?? true,
      limit: params.limit ?? 200,
      offset: params.offset ?? 0,
    });
    const rows = await http<InventoryRow[]>(hotelPath(`/inventory/items${query}`));
    return rows.map((row) => ({
      id: row.id,
      sku: row.sku ?? "",
      name: row.name,
      category: row.category_name ?? "Uncategorized",
      stock: Number(row.quantity),
      reorderAt: Number(row.minimum_quantity),
      unit: row.unit,
      unitCost: Number(row.unit_cost ?? 0),
    }));
  },
  categories: () => http<Array<{ id: string; name: string }>>(hotelPath("/inventory/categories")),
  lowStock: () => http<InventoryRow[]>(hotelPath("/inventory/low-stock")),
  create: (payload: {
    name: string;
    sku?: string | undefined;
    unit: string;
    quantity: number;
    minimum_quantity: number;
    unit_cost: number;
    location?: string | undefined;
  }) =>
    http<unknown>(hotelPath("/inventory/items"), { method: "POST", body: JSON.stringify(payload) }),
  createMovement: (
    itemId: string,
    payload: {
      movement_type: "Stock_In" | "Stock_Out" | "Adjustment";
      quantity: number;
      notes?: string | undefined;
    },
  ) =>
    http<unknown>(`${hotelPath(`/inventory/items/${encodeURIComponent(itemId)}/movements`)}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
export const financeService = {
  summary: (period: ReportPeriod = {}) => {
    const now = new Date();
    const dateTo =
      period.dateTo ??
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const dateFrom =
      period.dateFrom ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    return http<{
      date_from: string;
      date_to: string;
      total_income: number;
      total_expenses: number;
      net_profit: number;
      transaction_count: number;
    }>(`${hotelPath("/finance/summary")}${buildQuery({ date_from: dateFrom, date_to: dateTo })}`);
  },
  transactions: async (params: TransactionListParams = {}): Promise<Transaction[]> => {
    if (USE_MOCKS) return mockOr("/finance/transactions", () => m.transactions);
    const query = buildQuery({
      transaction_type: params.type,
      category_id: params.categoryId,
      search: params.search,
      date_from: params.dateFrom,
      date_to: params.dateTo,
      limit: params.limit ?? 200,
      offset: params.offset ?? 0,
    });
    const rows = await http<FinanceTransactionRow[]>(hotelPath(`/finance/transactions${query}`));
    return rows.map((row) => ({
      id: row.id,
      date: String(row.transaction_date),
      description: row.description,
      category: row.category_name ?? "Uncategorized",
      method: row.payment_method ?? "—",
      amount: Number(row.amount),
      type: String(row.transaction_type).toLowerCase() as Transaction["type"],
    }));
  },
  create: (payload: {
    transaction_type: "Income" | "Expense";
    description: string;
    amount: number;
    currency: string;
    payment_method?: string | undefined;
    reference_number?: string | undefined;
    transaction_date: string;
    notes?: string | undefined;
  }) =>
    http<unknown>(hotelPath("/finance/transactions"), {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
const reportPeriodQuery = (period: ReportPeriod = {}) =>
  buildQuery({ date_from: period.dateFrom, date_to: period.dateTo });
export const reportsService = {
  overview: (period: ReportPeriod = {}) =>
    http<ReportsOverview>(hotelPath(`/reports/overview${reportPeriodQuery(period)}`)),
  occupancy: (period: ReportPeriod = {}) =>
    http<
      Array<{
        date: string;
        occupied_rooms: number;
        operational_rooms: number;
        occupancy_rate: number;
        room_revenue: number;
      }>
    >(hotelPath(`/reports/occupancy${reportPeriodQuery(period)}`)),
  reservations: (period: ReportPeriod = {}) =>
    http<unknown[]>(hotelPath(`/reports/reservations${reportPeriodQuery(period)}`)),
  rooms: (period: ReportPeriod = {}) =>
    http<unknown[]>(hotelPath(`/reports/rooms${reportPeriodQuery(period)}`)),
  guests: (period: ReportPeriod = {}) =>
    http<unknown[]>(hotelPath(`/reports/guests${reportPeriodQuery(period)}`)),
  inventory: (period: ReportPeriod = {}) =>
    http<unknown[]>(hotelPath(`/reports/inventory${reportPeriodQuery(period)}`)),
};
export const hotelSettingsService = {
  get: async () => {
    const result = await http<{
      hotel_id: string;
      settings: Record<string, unknown>;
      persistence_ready: boolean;
    }>(hotelPath("/settings"));
    const currency = result.settings["currency"];
    if (typeof window !== "undefined" && typeof currency === "string")
      window.localStorage.setItem("hx-currency", currency);
    return result;
  },
  update: async (settings: Record<string, unknown>) => {
    const result = await http<{
      hotel_id: string;
      settings: Record<string, unknown>;
      persistence_ready: boolean;
    }>(hotelPath("/settings"), { method: "PUT", body: JSON.stringify({ settings }) });
    const currency = result.settings["currency"];
    if (typeof window !== "undefined" && typeof currency === "string")
      window.localStorage.setItem("hx-currency", currency);
    return result;
  },
  getReceptionistPermissions: () =>
    http<{ permissions: string[] }>(hotelPath("/settings/receptionist-permissions")),
  updateReceptionistPermissions: (permissions: string[]) =>
    http<{ permissions: string[] }>(hotelPath("/settings/receptionist-permissions"), {
      method: "PUT",
      body: JSON.stringify({ permissions }),
    }),
};
export const tourService = {
  packages: async (includeInactive = false): Promise<TourPackage[]> => {
    if (USE_MOCKS) return mockOr("/tours/packages", () => m.tourPackages);
    const rows = await http<TourPackageRow[]>(
      `/tours/packages${buildQuery({ include_inactive: includeInactive || undefined })}`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      duration: `${r.duration_days} days`,
      price: Number(r.base_price),
      capacity: 0,
      rating: 0,
      destination: r.destination ?? undefined,
      description: r.description,
      isActive: r.is_active,
    }));
  },
  departures: async (
    params: { dateFrom?: string; dateTo?: string } = {},
  ): Promise<TourDeparture[]> => {
    if (USE_MOCKS) return mockOr("/tours/departures", () => m.tourDepartures);
    const query = buildQuery({ date_from: params.dateFrom, date_to: params.dateTo });
    const rows = await http<TourDepartureRow[]>(`/tours/departures${query}`);
    return rows.map((r) => ({
      id: r.id,
      packageId: r.tour_package_id,
      packageName: r.package_name,
      date: r.departure_date,
      guide: "—",
      booked: Number(r.booked),
      capacity: Number(r.capacity),
      returnDate: r.return_date,
      pricePerPerson: Number(r.price_per_person),
      status: r.status,
    }));
  },
  bookings: async (params: { limit?: number } = {}): Promise<TourBooking[]> => {
    if (USE_MOCKS) return mockOr("/tours/bookings", () => m.tourBookings);
    const query = buildQuery({ limit: params.limit });
    const rows = await http<TourBookingRow[]>(`/tours/bookings${query}`);
    return rows.map((r) => ({
      id: r.id,
      guestName: r.guest_name,
      packageName: r.package_name,
      date: r.departure_date,
      pax: Number(r.persons_count),
      total: Number(r.total_amount),
      status: String(r.status).toLowerCase() as TourBooking["status"],
    }));
  },
  createPackage: (payload: {
    name: string;
    destination: string;
    duration_days: number;
    description?: string | undefined;
    base_price: number;
  }) => http<unknown>("/tours/packages", post(payload)),
  updatePackage: (
    id: string,
    payload: {
      name: string;
      destination: string;
      duration_days: number;
      description?: string | undefined;
      base_price: number;
      is_active: boolean;
    },
  ) =>
    http<unknown>(`/tours/packages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createDeparture: (payload: {
    tour_package_id: string;
    departure_date: string;
    return_date: string;
    capacity: number;
    price_per_person: number;
  }) => http<unknown>("/tours/departures", post(payload)),
  updateDeparture: (
    id: string,
    payload: {
      departure_date?: string | undefined;
      return_date?: string | undefined;
      capacity?: number | undefined;
      price_per_person?: number | undefined;
      status?:
        | "Scheduled"
        | "Confirmed"
        | "Boarding"
        | "In_Progress"
        | "Completed"
        | "Cancelled"
        | "Delayed"
        | undefined;
    },
  ) =>
    http<unknown>(`/tours/departures/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createBooking: (payload: {
    tour_departure_id: string;
    customer_id: string;
    booking_number: string;
    persons_count: number;
  }) => http<unknown>("/tours/bookings", post(payload)),
  updateBooking: (
    id: string,
    payload: { persons_count?: number | undefined; customer_id?: string | undefined },
  ) =>
    http<unknown>(`/tours/bookings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateBookingStatus: (id: string, status: string) =>
    http<unknown>(
      `/tours/bookings/${encodeURIComponent(id)}/status?new_status=${encodeURIComponent(status)}`,
      { method: "PATCH" },
    ),
};
export const notificationService = {
  list: async (params: NotificationListParams = {}): Promise<NotificationItem[]> => {
    if (USE_MOCKS) return mockOr("/notifications", () => m.notifications);
    const query = buildQuery({
      unread_only: params.unreadOnly ?? false,
      limit: params.limit ?? 50,
    });
    const rows = await http<NotificationRow[]>(`/notifications${query}`);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.subtitle ?? "",
      time: new Date(row.created_at).toLocaleString(),
      read: Boolean(row.is_read),
      targetPath: row.target_path ?? null,
      kind:
        row.type === "arrival"
          ? "checkin"
          : row.type === "low_stock"
            ? "system"
            : row.type === "finance"
              ? "finance"
              : "reservation",
    }));
  },
  unreadCount: () => http<{ count: number }>("/notifications/unread-count"),
  markRead: (id: string) =>
    http(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
  markAllRead: () => http<{ updated: number }>("/notifications/read-all", { method: "POST" }),
};

export function searchMock(q: string): SearchResult[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const has = (v: string) => v.toLowerCase().includes(s);
  return [
    ...m.guests
      .filter((g) => has(g.name) || has(g.email))
      .slice(0, 5)
      .map((g) => ({
        id: g.id,
        kind: "guest" as const,
        title: g.name,
        subtitle: `${g.country} · ${g.stays} stays`,
        to: "/guests",
      })),
    ...m.reservations
      .filter((r) => has(r.code) || has(r.guestName))
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        kind: "reservation" as const,
        title: r.code,
        subtitle: `${r.guestName} · Room ${r.roomNumber}`,
        to: "/reservations",
      })),
    ...m.rooms
      .filter((r) => has(r.number) || has(r.type))
      .slice(0, 5)
      .map((r) => ({
        id: r.id,
        kind: "room" as const,
        title: `Room ${r.number}`,
        subtitle: `${r.type} · ${r.status}`,
        to: "/rooms",
      })),
    ...m.tourPackages
      .filter((t) => has(t.name))
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        kind: "tour" as const,
        title: t.name,
        subtitle: `${t.duration} · $${t.price}`,
        to: "/tours",
      })),
  ];
}
export const staffService = {
  members: () => http<StaffMemberRow[]>("/staff/members"),
  updateMemberRole: (membershipId: string, role_code: "manager" | "receptionist") =>
    http<unknown>(`/staff/members/${encodeURIComponent(membershipId)}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role_code }),
    }),
  invitations: () => http<StaffInvitationRow[]>("/staff/invitations"),
  invite: (payload: {
    email: string;
    role_code: "manager" | "receptionist";
    branch_id?: string | undefined;
  }) => http<unknown>("/staff/invitations", post(payload)),
  accept: (payload: {
    token: string;
    username: string;
    first_name: string;
    last_name: string;
    password: string;
  }) => http<unknown>("/staff/invitations/accept", post(payload)),
};
export const searchService = {
  search: async (q: string): Promise<SearchResult[]> => {
    if (USE_MOCKS) return mockOr(`/search?q=${encodeURIComponent(q)}`, () => searchMock(q));
    const raw = await http<SearchResponse>(`${hotelPath("/search")}?q=${encodeURIComponent(q)}`);
    return [
      ...(raw.guests ?? []).map((row) => ({
        id: row.id,
        kind: "guest" as const,
        title: row.full_name,
        subtitle: row.phone ?? row.email ?? "Guest",
        to: "/guests",
      })),
      ...(raw.reservations ?? []).map((row) => ({
        id: row.id,
        kind: "reservation" as const,
        title: row.booking_number,
        subtitle: row.customer_name,
        to: "/reservations",
      })),
      ...(raw.rooms ?? []).map((row) => ({
        id: row.id,
        kind: "room" as const,
        title: `Room ${row.room_number}`,
        subtitle: row.status,
        to: "/rooms",
      })),
      ...(raw.tours ?? []).map((row) => ({
        id: row.id,
        kind: "tour" as const,
        title: row.name,
        subtitle: `${row.destination ?? ""}${row.next_departure ? ` · ${row.next_departure}` : ""}`,
        to: "/tours",
      })),
      ...(raw.finance ?? []).map((row) => ({
        id: row.id,
        kind: "finance" as const,
        title: row.reference_number || row.description,
        subtitle: `${row.category_name ?? "Finance"} · ${row.transaction_type} · ${row.amount}`,
        to: "/finance",
      })),
    ];
  },
};
