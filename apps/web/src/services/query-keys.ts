import type { QueryValue } from "./http";

type Id = string | null | undefined;

/**
 * Central query-key registry.
 *
 * Every entry exposes an `all` prefix (or a scope-specific prefix) so that
 * mutations can invalidate a whole family without repeating string literals.
 * React Query matches keys by prefix, so `queryKeys.rooms.all` invalidates
 * `queryKeys.rooms.forHotel(hotelId)`.
 */
export const queryKeys = {
  dashboard: {
    all: ["dashboard"] as const,
    forHotel: (hotelId: Id) => ["dashboard", hotelId] as const,
  },
  activity: {
    all: ["activity"] as const,
    forHotel: (hotelId: Id) => ["activity", hotelId] as const,
  },
  reservations: {
    all: ["reservations"] as const,
    forHotel: (hotelId: Id) => ["reservations", hotelId] as const,
    list: (hotelId: Id, filters: Record<string, QueryValue> = {}) =>
      ["reservations", hotelId, filters] as const,
    detail: (reservationId: string) => ["reservations", "detail", reservationId] as const,
    roomRack: (hotelId: Id, dateFrom: string, dateTo: string) =>
      ["reservations", "room-rack", hotelId, dateFrom, dateTo] as const,
  },
  rooms: {
    all: ["rooms"] as const,
    forHotel: (hotelId: Id) => ["rooms", hotelId] as const,
  },
  roomTypes: {
    all: ["room-types"] as const,
    forHotel: (hotelId: Id) => ["room-types", hotelId] as const,
  },
  guests: {
    all: ["guests"] as const,
    forHotel: (hotelId: Id) => ["guests", hotelId] as const,
    detail: (guestId: string) => ["guests", "detail", guestId] as const,
  },
  availability: {
    forHotel: (hotelId: Id, checkIn: string, checkOut: string) =>
      ["availability", hotelId, checkIn, checkOut] as const,
  },
  transactions: {
    all: ["transactions"] as const,
    forHotel: (hotelId: Id) => ["transactions", hotelId] as const,
  },
  financeSummary: {
    all: ["finance-summary"] as const,
    forHotel: (hotelId: Id) => ["finance-summary", hotelId] as const,
  },
  inventory: {
    all: ["inventory"] as const,
    forHotel: (hotelId: Id) => ["inventory", hotelId] as const,
    lowStock: (hotelId: Id) => ["inventory", "low-stock", hotelId] as const,
    categories: (hotelId: Id) => ["inventory", "categories", hotelId] as const,
  },
  reportsOverview: {
    all: ["reports-overview"] as const,
    forHotel: (hotelId: Id) => ["reports-overview", hotelId] as const,
  },
  reportsOccupancy: {
    all: ["reports-occupancy"] as const,
    forHotel: (hotelId: Id) => ["reports-occupancy", hotelId] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    forHotel: (hotelId: Id) => ["notifications", hotelId] as const,
  },
  notificationsUnread: {
    all: ["notifications-unread-count"] as const,
    forOrganization: (organizationId: Id) =>
      ["notifications-unread-count", organizationId] as const,
  },
  search: {
    all: ["search"] as const,
    forQuery: (hotelId: Id, query: string) => ["search", hotelId, query] as const,
    forTerm: (query: string) => ["search", query] as const,
  },
  tourPackages: {
    all: ["tour-packages"] as const,
  },
  tourDepartures: {
    all: ["tour-departures"] as const,
  },
  tourBookings: {
    all: ["tour-bookings"] as const,
  },
  staffInvitations: {
    all: ["staff-invitations"] as const,
  },
  staffMembers: {
    all: ["staff-members"] as const,
  },
  warehouseProducts: {
    all: ["warehouse-products"] as const,
  },
  warehouses: {
    all: ["warehouses"] as const,
    forScope: (organizationId: Id, branchId: Id) =>
      ["warehouses", organizationId, branchId] as const,
  },
  warehouseStock: {
    forWarehouse: (warehouseId: Id) => ["warehouse-stock", warehouseId] as const,
  },
} as const;
