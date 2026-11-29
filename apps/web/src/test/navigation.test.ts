import { describe, expect, it } from "vitest";
import { navFor, hasPermission } from "@/lib/navigation";
import type { SessionUser } from "@/services/types";

const base = {
  username: "user",
  phoneNumber: null,
  avatarUrl: null,
  hotels: [],
  permissionCodes: [],
  organizationId: "org",
  branchId: null,
  hotelId: null,
  hotelName: null,
  roleCode: "member",
};
const rec = (permissions: SessionUser["permissions"]): SessionUser => ({
  ...base,
  id: "1",
  name: "R",
  email: "r@x.com",
  role: "receptionist",
  permissions,
});
const managerPermissions: SessionUser["permissions"] = [
  "dashboard",
  "reservations",
  "guests",
  "rooms",
  "finance",
  "reports",
  "settings",
  "tours",
  "inventory",
];
const mgr: SessionUser = {
  ...base,
  id: "2",
  name: "M",
  email: "m@x.com",
  role: "manager",
  permissions: managerPermissions,
};

describe("role navigation", () => {
  it("manager order starts with Overview, Finance, Reports and ends with Settings when granted those permissions", () => {
    const keys = navFor(mgr).map((i) => i.key);
    expect(keys.slice(0, 3)).toEqual(["overview", "finance", "reports"]);
    expect(keys.at(-1)).toBe("settings");
  });
  it("receptionist never sees Finance, Reports or Settings without permission", () => {
    const keys = navFor(rec([])).map((i) => i.key);
    expect(keys).not.toContain("finance");
    expect(keys).not.toContain("reports");
    expect(keys).not.toContain("settings");
    expect(keys).not.toContain("tours");
  });
  it("receptionist sees Tours only when permitted", () => {
    expect(navFor(rec(["tours"])).map((i) => i.key)).toContain("tours");
    expect(hasPermission(rec(["finance"]), "finance")).toBe(true);
  });
  it("manager role alone does not bypass backend permission grants", () => {
    expect(navFor({ ...mgr, permissions: [] })).toEqual([]);
  });
});
