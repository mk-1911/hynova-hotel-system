import { describe, expect, it } from "vitest";
import { translateUI } from "@/lib/arabic-ui";

const arabic = /[\u0600-\u06FF]/;

describe("Arabic UI copy", () => {
  it("translates exact interface strings", () => {
    expect(translateUI("Invoices")).toBe("الفواتير");
    expect(translateUI("Record payment")).toBe("تسجيل دفعة");
    expect(translateUI("Suppliers")).toBe("الموردون");
  });

  it("translates dynamic strings through the prefix rules", () => {
    expect(translateUI("Room 101 status")).toBe("حالة الغرفة 101");
    expect(translateUI("Floor 3")).toBe("الطابق 3");
    expect(translateUI("min 5")).toBe("الحد الأدنى 5");
    expect(translateUI("Expires 12 Dec")).toContain("تنتهي الصلاحية");
  });

  it("leaves guest and property data untouched", () => {
    expect(translateUI("Laurent Dupont")).toBe("Laurent Dupont");
    expect(translateUI("HX-2481")).toBe("HX-2481");
  });

  it("never returns a key that has no Arabic translation", () => {
    for (const value of [
      "Invoices",
      "Suppliers",
      "Reporting period",
      "Outstanding balance",
      "Inventory valuation",
      "Guests CSV",
    ]) {
      expect(translateUI(value)).toMatch(arabic);
    }
  });
});
