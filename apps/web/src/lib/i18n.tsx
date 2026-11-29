import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { translateUI } from "./arabic-ui";

export type Lang = "en" | "ar";

const en = {
  overview: "Overview",
  reservations: "Reservations",
  guests: "Guests",
  roomTypes: "Room types",
  rooms: "Rooms",
  frontDesk: "Front desk",
  checkInOut: "Check-in / out",
  finance: "Finance",
  reports: "Reports",
  inventory: "Inventory",
  tours: "Tours",
  notifications: "Notifications",
  search: "Search",
  profile: "Profile",
  settings: "Settings",
  signOut: "Sign out",
  searchPlaceholder: "Search guests, reservations, rooms, tours…",
  management: "Management",
  operations: "Operations",
  account: "Account",
  viewAll: "View all",
  markAllRead: "Mark all as read",
  noNotifications: "You're all caught up",
  goodMorning: "Good morning",
  welcomeBack: "Welcome back",
  occupancy: "Occupancy rate",
  revenue: "Revenue",
  availableRooms: "Available rooms",
  arrivals: "Arrivals",
  departures: "Departures",
  todaysArrivals: "Today's arrivals",
  todaysDepartures: "Today's departures",
  pendingCheckIns: "Pending check-ins",
  currentGuests: "Current guests",
  recentReservations: "Recent reservations",
  activity: "Activity",
  newReservation: "New reservation",
  signIn: "Sign in",
  email: "Email",
  password: "Password",
  role: "Role",
  manager: "Manager",
  receptionist: "Receptionist",
  language: "Language",
  theme: "Theme",
  rowsPerPage: "Rows",
  noResults: "No results match your filters",
  clearFilters: "Clear filters",
  of: "of",
  all: "All",
  status: "Status",
  restricted: "This area is restricted",
  restrictedBody:
    "Your role doesn't include access to this section. Ask a manager to grant permission.",
};
type Dict = typeof en;
const ar: Dict = {
  overview: "نظرة عامة",
  reservations: "الحجوزات",
  guests: "النزلاء",
  roomTypes: "أنواع الغرف",
  rooms: "الغرف",
  frontDesk: "مكتب الاستقبال",
  checkInOut: "تسجيل الوصول / المغادرة",
  finance: "المالية",
  reports: "التقارير",
  inventory: "المخزون",
  tours: "الجولات",
  notifications: "الإشعارات",
  search: "بحث",
  profile: "الملف الشخصي",
  settings: "الإعدادات",
  signOut: "تسجيل الخروج",
  searchPlaceholder: "ابحث عن النزلاء والحجوزات والغرف والجولات…",
  management: "الإدارة",
  operations: "العمليات",
  account: "الحساب",
  viewAll: "عرض الكل",
  markAllRead: "تعليم الكل كمقروء",
  noNotifications: "لا توجد إشعارات جديدة",
  goodMorning: "صباح الخير",
  welcomeBack: "مرحبًا بعودتك",
  occupancy: "نسبة الإشغال",
  revenue: "الإيرادات",
  availableRooms: "الغرف المتاحة",
  arrivals: "الوصول",
  departures: "المغادرة",
  todaysArrivals: "وصول اليوم",
  todaysDepartures: "مغادرة اليوم",
  pendingCheckIns: "تسجيلات وصول معلقة",
  currentGuests: "النزلاء الحاليون",
  recentReservations: "أحدث الحجوزات",
  activity: "النشاط",
  newReservation: "حجز جديد",
  signIn: "تسجيل الدخول",
  email: "البريد الإلكتروني",
  password: "كلمة المرور",
  role: "الدور",
  manager: "مدير",
  receptionist: "موظف استقبال",
  language: "اللغة",
  theme: "المظهر",
  rowsPerPage: "صفوف",
  noResults: "لا توجد نتائج مطابقة",
  clearFilters: "مسح الفلاتر",
  of: "من",
  all: "الكل",
  status: "الحالة",
  restricted: "هذا القسم مقيد",
  restrictedBody: "دورك لا يتيح الوصول إلى هذا القسم. اطلب الإذن من المدير.",
};
export type TKey = keyof Dict;
const dicts: Record<Lang, Dict> = { en, ar };

type Ctx = {
  lang: Lang;
  dir: "ltr" | "rtl";
  setLang: (l: Lang) => void;
  t: (k: TKey) => string;
  tx: (value: string) => string;
};
const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const saved = localStorage.getItem("hx-lang");
    if (saved === "ar" || saved === "en") setLangState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  useEffect(() => {
    if (
      lang !== "ar" ||
      typeof document === "undefined" ||
      !document.body ||
      typeof MutationObserver === "undefined"
    )
      return;
    const originalText = new Map<Text, string>();
    const originalAttributes = new Map<Element, Map<string, string>>();
    const translateDom = () => {
      const walker = document.createTreeWalker(
        document.body,
        typeof NodeFilter === "undefined" ? 4 : NodeFilter.SHOW_TEXT,
      );
      const textNodes: Text[] = [];
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const parent = node.parentElement;
        if (!parent || parent.closest("script,style,textarea,input,code,pre,[data-no-translate]"))
          continue;
        textNodes.push(node);
      }
      for (const node of textNodes) {
        const current = node.nodeValue ?? "";
        const translated = translateUI(current);
        if (translated !== current) {
          originalText.set(node, current);
          node.nodeValue = translated;
        }
      }
      const attributeNames = ["placeholder", "aria-label", "title", "alt"];
      document
        .querySelectorAll<HTMLElement>("body *:not([data-no-translate])")
        .forEach((element) => {
          if (element.closest("[data-no-translate]")) return;
          for (const attribute of attributeNames) {
            const current = element.getAttribute(attribute);
            if (!current) continue;
            const translated = translateUI(current);
            if (translated !== current) {
              if (!originalAttributes.has(element)) originalAttributes.set(element, new Map());
              const originals = originalAttributes.get(element)!;
              originals.set(attribute, current);
              element.setAttribute(attribute, translated);
            }
          }
        });
    };
    translateDom();
    const observer = new MutationObserver(() => translateDom());
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder", "aria-label", "title", "alt"],
    });
    return () => {
      observer.disconnect();
      for (const [node, original] of originalText) if (node.isConnected) node.nodeValue = original;
      for (const [element, attributes] of originalAttributes)
        if (element.isConnected) {
          for (const [attribute, original] of attributes) element.setAttribute(attribute, original);
        }
    };
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("hx-lang", l);
  }, []);
  const t = useCallback((k: TKey) => dicts[lang][k], [lang]);
  const tx = useCallback((value: string) => (lang === "ar" ? translateUI(value) : value), [lang]);
  return (
    <I18nContext.Provider value={{ lang, dir: lang === "ar" ? "rtl" : "ltr", setLang, t, tx }}>
      {children}
    </I18nContext.Provider>
  );
}
export function useI18n() {
  const c = useContext(I18nContext);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}
