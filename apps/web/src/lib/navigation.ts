import {
  LayoutDashboard,
  Wallet,
  BarChart3,
  CalendarCheck,
  Compass,
  Users,
  BedDouble,
  Package,
  ConciergeBell,
  Settings,
  DoorOpen,
  Layers,
  type LucideIcon,
} from "lucide-react";
import type { TKey } from "./i18n";
import type { Permission, Role, SessionUser } from "@/services/types";

export type NavItem = { key: TKey; to: string; icon: LucideIcon; permission?: Permission };

const ITEMS = {
  overview: { key: "overview", to: "/dashboard", icon: LayoutDashboard, permission: "dashboard" },
  finance: { key: "finance", to: "/finance", icon: Wallet, permission: "finance" },
  reports: { key: "reports", to: "/reports", icon: BarChart3, permission: "reports" },
  reservations: {
    key: "reservations",
    to: "/reservations",
    icon: CalendarCheck,
    permission: "reservations",
  },
  tours: { key: "tours", to: "/tours", icon: Compass, permission: "tours" },
  guests: { key: "guests", to: "/guests", icon: Users, permission: "guests" },
  rooms: { key: "rooms", to: "/rooms", icon: BedDouble, permission: "rooms" },
  roomTypes: { key: "roomTypes", to: "/room-types", icon: Layers, permission: "rooms" },
  inventory: { key: "inventory", to: "/inventory", icon: Package, permission: "inventory" },
  frontDesk: { key: "frontDesk", to: "/front-desk", icon: ConciergeBell, permission: "rooms" },
  checkInOut: { key: "checkInOut", to: "/check-in", icon: DoorOpen, permission: "reservations" },
  settings: { key: "settings", to: "/settings", icon: Settings, permission: "settings" },
} satisfies Record<string, NavItem>;

/** Role-specific order. Items with a permission are shown only when the user holds it. */
const ORDER: Record<Role, NavItem[]> = {
  manager: [
    ITEMS.overview,
    ITEMS.finance,
    ITEMS.reports,
    ITEMS.reservations,
    ITEMS.tours,
    ITEMS.guests,
    ITEMS.rooms,
    ITEMS.roomTypes,
    ITEMS.inventory,
    ITEMS.frontDesk,
    ITEMS.checkInOut,
    ITEMS.settings,
  ],
  receptionist: [
    ITEMS.overview,
    ITEMS.reservations,
    ITEMS.guests,
    ITEMS.rooms,
    ITEMS.frontDesk,
    ITEMS.checkInOut,
    ITEMS.tours,
    ITEMS.finance,
    ITEMS.reports,
    ITEMS.settings,
  ],
};

export function navFor(user: SessionUser): NavItem[] {
  return ORDER[user.role].filter((i) => !i.permission || hasPermission(user, i.permission));
}

export function hasPermission(user: SessionUser, p: Permission): boolean {
  return user.permissions.includes(p);
}

export function hasPermissionCode(user: SessionUser, code: string): boolean {
  return user.permissionCodes.includes(code);
}
