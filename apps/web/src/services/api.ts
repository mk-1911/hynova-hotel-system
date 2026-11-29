/**
 * Service layer. Every function mirrors an expected FastAPI endpoint. Calls are same-origin by default (Vercel proxy);
 * calls go to the backend. Mock data is available only when VITE_USE_MOCKS=true.
 */
import { API_BASE_URL, API_V1_PREFIX, USE_MOCKS } from "./config";
import { delay, http, ApiError } from "./http";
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
  InventoryItem,
  Transaction,
  NotificationItem,
  TourPackage,
  TourDeparture,
  TourBooking,
  Invoice,
  Supplier,
  InvoiceLine,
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
      raw.has_avatar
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
          totalRooms: m.rooms.length,
          arrivals: 12,
          departures: 14,
          inHouse: occupied,
          pendingCheckIns: 9,
          revenueSeries: months.map((label) => ({ label, revenue: 0, target: 0 })),
          occupancySeries: days.map((label) => ({ label, occupancy: 0 })),
        };
      });
    const raw = await http<any>(hotelPath("/dashboard"));
    const metrics = raw.metrics;
    return {
      occupancy: Number(metrics.occupancy_rate),
      revenue: Number(metrics.revenue_this_month),
      reservations: Number(metrics.upcoming_reservations_count),
      availableRooms: Number(metrics.available_rooms),
      totalRooms: Number(metrics.total_rooms),
      arrivals: Number(metrics.arrivals_today),
      departures: Number(metrics.departures_today),
      inHouse: Number(metrics.in_house_guests),
      pendingCheckIns: Number(metrics.arrivals_today),
      revenueSeries: (raw.occupancy_trends ?? []).map((point: any) => ({
        label: String(point.date),
        revenue: Number(point.revenue),
        target: 0,
      })),
      occupancySeries: (raw.occupancy_trends ?? []).map((point: any) => ({
        label: String(point.date),
        occupancy: Number(point.occupancy_rate),
      })),
    };
  },
  activity: async () => {
    if (USE_MOCKS) return mockOr("/dashboard/activity", () => m.activities);
    const raw = await http<any>(hotelPath("/dashboard"));
    return [
      ...(raw.recent_reservations ?? []).map((row: any) => ({
        id: row.reservation_id,
        actor: row.customer_name,
        action: "Reservation",
        target: row.booking_number,
        time: dateLabel(row.check_in),
      })),
      ...(raw.recent_transactions ?? []).map((row: any) => ({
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
  list: async (): Promise<Reservation[]> => {
    if (USE_MOCKS) return mockOr("/reservations", () => m.reservations);
    const rows = await http<any[]>(hotelPath("/reservations?limit=100"));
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
      status:
        statusKey(row.status) === "no_show"
          ? "cancelled"
          : (statusKey(row.status) as Reservation["status"]),
      source: "Direct",
    }));
  },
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
  }) => http<any>("/reservations", { method: "POST", body: JSON.stringify(payload) }),
  update: (id: string, payload: { check_in?: string; check_out?: string }) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  checkIn: (id: string) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}/check-in?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "POST" },
    ),
  checkOut: (id: string) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}/check-out?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "POST" },
    ),
  confirm: (id: string) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}/confirm?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "POST" },
    ),
  noShow: (id: string) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}/no-show?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "POST" },
    ),
  cancel: (id: string, reason?: string) =>
    http<any>(
      `/reservations/${encodeURIComponent(id)}/cancel?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "POST", body: JSON.stringify({ reason }) },
    ),
};
export const guestService = {
  list: async (): Promise<Guest[]> => {
    if (USE_MOCKS) return mockOr("/guests", () => m.guests);
    const rows = await http<any[]>("/customers?limit=100");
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
  create: (payload: { full_name: string; email?: string | undefined; phone: string }) =>
    http<any>("/customers", { method: "POST", body: JSON.stringify(payload) }),
  update: (
    id: string,
    payload: { full_name?: string; email?: string; phone?: string; nationality?: string },
  ) =>
    http<any>(`/customers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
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
  list: async (): Promise<Room[]> => {
    if (USE_MOCKS) return mockOr("/rooms", () => m.rooms);
    const rows = await http<any[]>(hotelPath("/rooms"));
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
    const rows = await http<any[]>(hotelPath("/room-types"));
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
    http<any[]>(
      `${hotelPath("/availability")}?check_in=${encodeURIComponent(checkIn)}&check_out=${encodeURIComponent(checkOut)}`,
    ),
  createRoomType: (payload: {
    hotel_id: string;
    name: string;
    capacity: number;
    base_rate: number;
    description?: string;
  }) => http<any>("/room-types", { method: "POST", body: JSON.stringify(payload) }),
  updateType: (
    id: string,
    payload: {
      name?: string;
      capacity?: number;
      base_rate?: number;
      description?: string;
      is_active?: boolean;
    },
  ) =>
    http<any>(
      `/room-types/${encodeURIComponent(id)}?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  deleteType: (id: string) =>
    http<any>(
      `/room-types/${encodeURIComponent(id)}?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "DELETE" },
    ),
  createRoom: (payload: {
    hotel_id: string;
    room_type_id: string;
    room_number: string;
    floor_number: number;
  }) => http<any>("/rooms", { method: "POST", body: JSON.stringify(payload) }),
  updateRoomStatus: (
    roomId: string,
    status: "Available" | "Reserved" | "Maintenance" | "Cleaning" | "Out_of_Service",
  ) =>
    http<any>(
      `/rooms/${encodeURIComponent(roomId)}?hotel_id=${encodeURIComponent(selectedHotelId())}`,
      { method: "PATCH", body: JSON.stringify({ status }) },
    ),
};
export const inventoryService = {
  products: () => http<any[]>("/products"),
  createProduct: (payload: {
    name: string;
    sku?: string | undefined;
    unit: string;
    minimum_stock: number;
  }) => http<any>("/products", post(payload)),
  warehouses: () => http<any[]>("/warehouses"),
  createWarehouse: (payload: {
    name: string;
    branch_id?: string | undefined;
    location?: string | undefined;
  }) => http<any>("/warehouses", post(payload)),
  updateWarehouse: (
    id: string,
    payload: { name?: string; location?: string; is_active?: boolean },
  ) =>
    http<any>(`/warehouses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  warehouseStock: (id: string) => http<any[]>(`/warehouses/${encodeURIComponent(id)}/stock`),
  createWarehouseMovement: (
    id: string,
    payload: {
      product_id: string;
      movement_type: string;
      quantity: number;
      reference_number?: number;
    },
  ) => http<any>(`/warehouses/${encodeURIComponent(id)}/movements`, post(payload)),
  updateItem: (
    id: string,
    payload: {
      name?: string;
      sku?: string;
      unit?: string;
      minimum_quantity?: number;
      unit_cost?: number;
      location?: string;
    },
  ) =>
    http<any>(hotelPath(`/inventory/items/${encodeURIComponent(id)}`), {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  categories: () => http<any[]>(hotelPath("/inventory/categories")),
  createCategory: (payload: { name: string }) =>
    http<any>(hotelPath("/inventory/categories"), post(payload)),
  suppliers: async (): Promise<Supplier[]> => {
    const rows = await http<any[]>(hotelPath("/inventory/suppliers"));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.supplier_code ?? "",
      contactName: row.contact_name ?? "",
      email: row.email ?? "",
      phone: row.phone ?? "",
      address: row.address ?? "",
      active: Boolean(row.is_active),
    }));
  },
  createSupplier: (payload: {
    name: string;
    supplier_code?: string | undefined;
    contact_name?: string | undefined;
    email?: string | undefined;
    phone?: string | undefined;
    address?: string | undefined;
  }) => http<any>(hotelPath("/inventory/suppliers"), post(payload)),
  list: async (): Promise<InventoryItem[]> => {
    if (USE_MOCKS) return mockOr("/inventory", () => m.inventory);
    const rows = await http<any[]>(hotelPath("/inventory/items?limit=200"));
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
  create: (payload: {
    name: string;
    sku?: string | undefined;
    unit: string;
    quantity: number;
    minimum_quantity: number;
    unit_cost: number;
    location?: string | undefined;
  }) => http<any>(hotelPath("/inventory/items"), { method: "POST", body: JSON.stringify(payload) }),
  createMovement: (
    itemId: string,
    payload: {
      movement_type: "Stock_In" | "Stock_Out" | "Adjustment";
      quantity: number;
      notes?: string | undefined;
    },
  ) =>
    http<any>(`${hotelPath(`/inventory/items/${encodeURIComponent(itemId)}/movements`)}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
export const financeService = {
  summary: () => {
    const now = new Date();
    const dateTo = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const dateFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    return http<{
      date_from: string;
      date_to: string;
      total_income: number;
      total_expenses: number;
      net_profit: number;
      transaction_count: number;
    }>(`${hotelPath("/finance/summary")}?date_from=${dateFrom}&date_to=${dateTo}`);
  },
  transactions: async (): Promise<Transaction[]> => {
    if (USE_MOCKS) return mockOr("/finance/transactions", () => m.transactions);
    const rows = await http<any[]>(hotelPath("/finance/transactions?limit=200"));
    return rows.map((row) => ({
      id: row.id,
      date: String(row.transaction_date),
      description: row.description,
      category: row.category_name ?? "Uncategorized",
      categoryId: row.category_id ?? null,
      method: row.payment_method ?? "—",
      amount: Number(row.amount),
      type: String(row.transaction_type).toLowerCase() as Transaction["type"],
    }));
  },
  invoices: async (): Promise<Invoice[]> => {
    const rows = await http<any[]>(`${hotelPath("/finance/invoices")}?limit=100`);
    return rows.map((row) => ({
      id: row.id,
      number: row.invoice_number ?? "",
      customerName: row.customer_name ?? "Guest",
      customerPhone: row.customer_phone ?? "",
      date: String(row.invoice_date ?? ""),
      dueDate: String(row.due_date ?? ""),
      total: Number(row.total_amount ?? 0),
      paid: Number(row.paid_amount ?? 0),
      balance: Number(row.balance_due ?? 0),
      status: String(row.status ?? "Draft"),
      currency: row.currency ?? "EGP",
    }));
  },
  createInvoice: (payload: {
    customer_id: string;
    invoice_date: string;
    due_date: string;
    currency: string;
    items: InvoiceLine[];
    issue_immediately: boolean;
  }) => http<any>(hotelPath("/finance/invoices"), post(payload)),
  recordPayment: (
    invoiceId: string,
    payload: { amount: number; payment_method: string; transaction_reference?: string | undefined },
  ) =>
    http<any>(
      hotelPath(`/finance/invoices/${encodeURIComponent(invoiceId)}/payments`),
      post(payload),
    ),
  categories: () => http<any[]>(hotelPath("/finance/categories")),
  createCategory: (payload: { name: string; category_type: "Income" | "Expense" }) =>
    http<any>(hotelPath("/finance/categories"), post(payload)),
  updateTransaction: (
    id: string,
    payload: {
      transaction_type?: "Income" | "Expense";
      description?: string;
      amount?: number;
      category_id?: string | undefined;
      payment_method?: string | undefined;
      reference_number?: string | undefined;
      transaction_date?: string;
    },
  ) =>
    http<any>(hotelPath(`/finance/transactions/${encodeURIComponent(id)}`), {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTransaction: (id: string) =>
    http<void>(hotelPath(`/finance/transactions/${encodeURIComponent(id)}`), {
      method: "DELETE",
    }),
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
    http<any>(hotelPath("/finance/transactions"), {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
const rangeQuery = (dateFrom?: string, dateTo?: string) => {
  const params = new URLSearchParams();
  if (dateFrom) params.set("date_from", dateFrom);
  if (dateTo) params.set("date_to", dateTo);
  const query = params.toString();
  return query ? `?${query}` : "";
};
export const reportsService = {
  overview: (dateFrom?: string, dateTo?: string) =>
    http<any>(hotelPath(`/reports/overview${rangeQuery(dateFrom, dateTo)}`)),
  occupancy: (dateFrom?: string, dateTo?: string) =>
    http<
      Array<{
        date: string;
        occupied_rooms: number;
        operational_rooms: number;
        occupancy_rate: number;
        room_revenue: number;
      }>
    >(hotelPath(`/reports/occupancy${rangeQuery(dateFrom, dateTo)}`)),
  reservations: (dateFrom?: string, dateTo?: string) =>
    http<any[]>(hotelPath(`/reports/reservations${rangeQuery(dateFrom, dateTo)}`)),
  guests: (dateFrom?: string, dateTo?: string) =>
    http<
      Array<{
        customer_id: string;
        full_name: string;
        phone: string | null;
        email: string | null;
        nationality: string | null;
        stay_count: number;
        total_nights: number;
        total_spend: number;
        last_stay: string | null;
      }>
    >(hotelPath(`/reports/guests${rangeQuery(dateFrom, dateTo)}`)),
  inventory: () =>
    http<
      Array<{
        id: string;
        name: string;
        sku: string | null;
        unit: string;
        quantity: number;
        minimum_quantity: number;
        unit_cost: number;
        stock_value: number;
        is_low_stock: boolean;
        shortage: number;
      }>
    >(hotelPath("/reports/inventory")),
};
export const hotelSettingsService = {
  get: async () => {
    const result = await http<{
      hotel_id: string;
      settings: Record<string, unknown>;
      persistence_ready: boolean;
    }>(hotelPath("/settings"));
    if (typeof window !== "undefined" && typeof result.settings["currency"] === "string")
      window.localStorage.setItem("hx-currency", result.settings["currency"]);
    return result;
  },
  update: async (settings: Record<string, unknown>) => {
    const result = await http<{
      hotel_id: string;
      settings: Record<string, unknown>;
      persistence_ready: boolean;
    }>(hotelPath("/settings"), { method: "PUT", body: JSON.stringify({ settings }) });
    if (typeof window !== "undefined" && typeof result.settings["currency"] === "string")
      window.localStorage.setItem("hx-currency", result.settings["currency"]);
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
  packages: async (): Promise<TourPackage[]> => {
    if (USE_MOCKS) return mockOr("/tours/packages", () => m.tourPackages);
    const rows = await http<any[]>("/tours/packages");
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      duration: `${r.duration_days} days`,
      price: Number(r.base_price),
      capacity: 0,
      rating: 0,
      destination: r.destination,
      description: r.description,
      isActive: r.is_active,
    }));
  },
  departures: async (): Promise<TourDeparture[]> => {
    if (USE_MOCKS) return mockOr("/tours/departures", () => m.tourDepartures);
    const rows = await http<any[]>("/tours/departures");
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
  bookings: async (): Promise<TourBooking[]> => {
    if (USE_MOCKS) return mockOr("/tours/bookings", () => m.tourBookings);
    const rows = await http<any[]>("/tours/bookings?limit=200");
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
  }) => http("/tours/packages", post(payload)),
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
    http(`/tours/packages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createDeparture: (payload: {
    tour_package_id: string;
    departure_date: string;
    return_date: string;
    capacity: number;
    price_per_person: number;
  }) => http("/tours/departures", post(payload)),
  updateDeparture: (
    id: string,
    payload: {
      departure_date?: string;
      return_date?: string;
      capacity?: number;
      price_per_person?: number;
      status?: string;
    },
  ) =>
    http(`/tours/departures/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createBooking: (payload: {
    tour_departure_id: string;
    customer_id: string;
    booking_number: string;
    persons_count: number;
  }) => http("/tours/bookings", post(payload)),
  updateBooking: (id: string, payload: { persons_count?: number; customer_id?: string }) =>
    http(`/tours/bookings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateBookingStatus: (id: string, status: string) =>
    http(
      `/tours/bookings/${encodeURIComponent(id)}/status?new_status=${encodeURIComponent(status)}`,
      { method: "PATCH" },
    ),
};
export const notificationService = {
  list: async (): Promise<NotificationItem[]> => {
    if (USE_MOCKS) return mockOr("/notifications", () => m.notifications);
    const rows = await http<any[]>("/notifications");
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
  members: () => http<any[]>("/staff/members"),
  updateMemberRole: (membershipId: string, role_code: "manager" | "receptionist") =>
    http<any>(`/staff/members/${encodeURIComponent(membershipId)}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role_code }),
    }),
  invitations: () => http<any[]>("/staff/invitations"),
  invite: (payload: { email: string; role_code: "manager" | "receptionist"; branch_id?: string }) =>
    http<any>("/staff/invitations", post(payload)),
  accept: (payload: {
    token: string;
    username: string;
    first_name: string;
    last_name: string;
    password: string;
  }) => http<any>("/staff/invitations/accept", post(payload)),
};
export const searchService = {
  search: async (q: string): Promise<SearchResult[]> => {
    if (USE_MOCKS) return mockOr(`/search?q=${encodeURIComponent(q)}`, () => searchMock(q));
    const raw = await http<any>(`${hotelPath("/search")}?q=${encodeURIComponent(q)}`);
    return [
      ...(raw.guests ?? []).map((row: any) => ({
        id: row.id,
        kind: "guest" as const,
        title: row.full_name,
        subtitle: row.phone ?? row.email ?? "Guest",
        to: "/guests",
      })),
      ...(raw.reservations ?? []).map((row: any) => ({
        id: row.id,
        kind: "reservation" as const,
        title: row.booking_number,
        subtitle: row.customer_name,
        to: "/reservations",
      })),
      ...(raw.rooms ?? []).map((row: any) => ({
        id: row.id,
        kind: "room" as const,
        title: `Room ${row.room_number}`,
        subtitle: row.status,
        to: "/rooms",
      })),
      ...(raw.tours ?? []).map((row: any) => ({
        id: row.id,
        kind: "tour" as const,
        title: row.name,
        subtitle: `${row.destination}${row.next_departure ? ` · ${row.next_departure}` : ""}`,
        to: "/tours",
      })),
      ...(raw.finance ?? []).map((row: any) => ({
        id: row.id,
        kind: "finance" as const,
        title: row.reference_number || row.description,
        subtitle: `${row.category_name ?? "Finance"} · ${row.transaction_type} · ${row.amount}`,
        to: "/finance",
      })),
    ];
  },
};
