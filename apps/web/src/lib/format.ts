type SupportedLocale = "en-GB" | "ar-EG";

function getLocale(): SupportedLocale {
  if (typeof window === "undefined") return "en-GB";

  try {
    return window.localStorage.getItem("hx-lang") === "ar" ? "ar-EG" : "en-GB";
  } catch {
    return "en-GB";
  }
}

function getCurrency(currency?: string): string {
  if (currency) return currency;

  if (typeof window !== "undefined") {
    try {
      return window.localStorage.getItem("hx-currency") || "EGP";
    } catch {
      // Use the application default.
    }
  }

  return "EGP";
}

function validDate(value: string | Date): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (!value) return null;

  // Parse date-only values as UTC to avoid the previous-day timezone bug.
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00.000Z` : value;

  const date = new Date(normalized);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function number(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale: SupportedLocale = getLocale(),
): string {
  if (!Number.isFinite(value)) return "—";

  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    ...options,
  }).format(value);
}

export function money(
  value: number,
  currency?: string,
  locale: SupportedLocale = getLocale(),
): string {
  if (!Number.isFinite(value)) return "—";

  const code = getCurrency(currency);

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${number(value, { maximumFractionDigits: 0 }, locale)} ${code}`;
  }
}

export function shortDate(value: string | Date, locale: SupportedLocale = getLocale()): string {
  const date = validDate(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatDate(value: string | Date, locale: SupportedLocale = getLocale()): string {
  const date = validDate(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function dateTime(value: string | Date, locale: SupportedLocale = getLocale()): string {
  const date = validDate(value);

  if (!date) return "—";

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function percent(
  value: number,
  maximumFractionDigits = 1,
  locale: SupportedLocale = getLocale(),
): string {
  if (!Number.isFinite(value)) return "—";

  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits,
  }).format(value);
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toLocaleUpperCase();
}
