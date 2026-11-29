/** Persist the property currency so every money() call follows Settings. */
export const setCurrency = (code: string) => {
  if (typeof window !== "undefined" && code) window.localStorage.setItem("hx-currency", code);
};

export const money = (n: number, currency?: string) => {
  const saved = typeof window !== "undefined" ? window.localStorage.getItem("hx-currency") : null;
  const code = currency ?? saved ?? "EGP";
  // Whole amounts stay clean; anything with cents keeps them, so a balance never
  // displays as a rounded figure that does not match the ledger.
  const digits = Number.isInteger(n) ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(n);
  } catch {
    return (
      new Intl.NumberFormat("en-US", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(n) + ` ${code}`
    );
  }
};

const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

/** "12 Nov" in English, "12 نوفمبر" in Arabic, "—" for a missing or invalid date. */
export const shortDate = (iso: string) => {
  if (!iso) return "—";
  const date = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "—";
  const arabic = typeof document !== "undefined" && document.documentElement.lang === "ar";
  if (arabic) return `${date.getUTCDate()} ${ARABIC_MONTHS[date.getUTCMonth()]}`;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
};
export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
