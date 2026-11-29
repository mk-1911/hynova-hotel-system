import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { translateUI } from "./arabic-ui";

export type Lang = "en" | "ar";
export type Direction = "ltr" | "rtl";

const en = {
  // Navigation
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

  // General
  search: "Search",
  profile: "Profile",
  settings: "Settings",
  signOut: "Sign out",
  management: "Management",
  operations: "Operations",
  account: "Account",
  viewAll: "View all",
  markAllRead: "Mark all as read",
  noNotifications: "You're all caught up",
  language: "Language",
  theme: "Theme",
  rowsPerPage: "Rows",
  noResults: "No results match your filters",
  clearFilters: "Clear filters",
  of: "of",
  all: "All",
  status: "Status",
  loading: "Loading...",
  save: "Save",
  cancel: "Cancel",
  confirm: "Confirm",
  delete: "Delete",
  edit: "Edit",
  create: "Create",
  update: "Update",
  close: "Close",
  actions: "Actions",
  details: "Details",
  name: "Name",
  email: "Email",
  phone: "Phone",
  date: "Date",
  time: "Time",
  amount: "Amount",
  total: "Total",
  description: "Description",
  notes: "Notes",
  optional: "Optional",
  required: "Required",
  back: "Back",
  next: "Next",
  previous: "Previous",
  refresh: "Refresh",
  export: "Export",
  filter: "Filter",
  filters: "Filters",
  sort: "Sort",
  clear: "Clear",
  yes: "Yes",
  no: "No",

  // Search
  searchPlaceholder: "Search guests, reservations, rooms, tours…",
  noSearchResults: "No matching results",
  searchHint: "Search by name, reference, room number or keyword",

  // Dashboard
  goodMorning: "Good morning",
  goodAfternoon: "Good afternoon",
  goodEvening: "Good evening",
  welcomeBack: "Welcome back",
  occupancy: "Occupancy rate",
  revenue: "Revenue",
  incomeThisMonth: "Income this month",
  expensesThisMonth: "Expenses this month",
  netThisMonth: "Net this month",
  transactions: "Transactions",
  financeDescription: "Cash flow, revenue streams and every transaction in one ledger.",
  postedTransactions: "Posted finance transactions",
  recentTransactionsByCategory: "Recent transactions by category",
  searchTransactions: "Search transactions…",
  inventoryDescription: "Linen, amenities, minibar and maintenance stock with reorder alerts.",
  trackedItems: "Tracked items",
  belowReorderLevel: "Below reorder level",
  stockValue: "Stock value",
  experiences: "Experiences",
  tourPackages: "Packages",
  tourDepartures: "Departures",
  tourBookings: "Bookings",
  toursDescription:
    "Curated excursions — manage packages, scheduled departures and guest bookings.",
  analytics: "Analytics",
  reportsDescription: "Live operational and financial figures from the selected property.",
  netProfit: "Net profit",
  lowStockItems: "Low-stock items",
  activeGuests: "Active guests",
  dailyRoomRevenue: "Daily room revenue",
  dailyOccupancy: "Daily occupancy",
  exportOccupancyCsv: "Export occupancy CSV",
  noOccupancyData: "There is no occupancy data to export",
  inbox: "Inbox",
  system: "System",
  notificationsDescription: "Everything that happened across your property.",
  unreadNotifications: "Unread",
  emptyNotifications: "Nothing here",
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

  // Authentication
  signIn: "Sign in",
  password: "Password",
  role: "Role",
  manager: "Manager",
  receptionist: "Receptionist",
  username: "Username",
  forgotPassword: "Forgot password?",
  rememberMe: "Remember me",
  verifyCode: "Verification code",
  resendCode: "Resend code",

  // Tables and access
  restricted: "This area is restricted",
  restrictedBody:
    "Your role doesn't include access to this section. Ask a manager to grant permission.",
  showing: "Showing",
  results: "results",
  page: "Page",
  ofPages: "of",
  noData: "No data available",
  tryAgain: "Try again",

  // Status
  active: "Active",
  inactive: "Inactive",
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  available: "Available",
  occupied: "Occupied",
  maintenance: "Maintenance",

  // Feedback
  savedSuccessfully: "Saved successfully",
  updatedSuccessfully: "Updated successfully",
  deletedSuccessfully: "Deleted successfully",
  somethingWentWrong: "Something went wrong",
  unexpectedError: "An unexpected error occurred",
  networkError: "Unable to connect. Check your internet connection.",
  noPermission: "You don't have permission to perform this action.",
} as const;

type Dictionary = Record<keyof typeof en, string>;

const ar: Dictionary = {
  // Navigation
  overview: "نظرة عامة",
  reservations: "الحجوزات",
  guests: "النزلاء",
  roomTypes: "أنواع الغرف",
  rooms: "الغرف",
  frontDesk: "مكتب الاستقبال",
  checkInOut: "تسجيل الوصول والمغادرة",
  finance: "المالية",
  reports: "التقارير",
  inventory: "المخزون",
  tours: "الجولات السياحية",
  notifications: "الإشعارات",

  // General
  search: "بحث",
  profile: "الملف الشخصي",
  settings: "الإعدادات",
  signOut: "تسجيل الخروج",
  management: "الإدارة",
  operations: "العمليات",
  account: "الحساب",
  viewAll: "عرض الكل",
  markAllRead: "تحديد الكل كمقروء",
  noNotifications: "أنت على اطلاع بكل شيء",
  language: "اللغة",
  theme: "المظهر",
  rowsPerPage: "عدد الصفوف",
  noResults: "لا توجد نتائج تطابق عوامل التصفية",
  clearFilters: "مسح عوامل التصفية",
  of: "من",
  all: "الكل",
  status: "الحالة",
  loading: "جارٍ التحميل...",
  save: "حفظ",
  cancel: "إلغاء",
  confirm: "تأكيد",
  delete: "حذف",
  edit: "تعديل",
  create: "إنشاء",
  update: "تحديث",
  close: "إغلاق",
  actions: "الإجراءات",
  details: "التفاصيل",
  name: "الاسم",
  email: "البريد الإلكتروني",
  phone: "رقم الهاتف",
  date: "التاريخ",
  time: "الوقت",
  amount: "المبلغ",
  total: "الإجمالي",
  description: "الوصف",
  notes: "ملاحظات",
  optional: "اختياري",
  required: "مطلوب",
  back: "رجوع",
  next: "التالي",
  previous: "السابق",
  refresh: "تحديث",
  export: "تصدير",
  filter: "تصفية",
  filters: "عوامل التصفية",
  sort: "ترتيب",
  clear: "مسح",
  yes: "نعم",
  no: "لا",

  // Search
  searchPlaceholder: "ابحث عن النزلاء والحجوزات والغرف والجولات...",
  noSearchResults: "لا توجد نتائج مطابقة",
  searchHint: "ابحث بالاسم أو المرجع أو رقم الغرفة أو كلمة مفتاحية",

  // Dashboard
  goodMorning: "صباح الخير",
  goodAfternoon: "بعد الظهر",
  goodEvening: "مساء الخير",
  welcomeBack: "مرحبًا بعودتك",
  occupancy: "نسبة الإشغال",
  revenue: "الإيرادات",
  incomeThisMonth: "إيرادات هذا الشهر",
  expensesThisMonth: "مصروفات هذا الشهر",
  netThisMonth: "صافي هذا الشهر",
  transactions: "المعاملات",
  financeDescription: "التدفق النقدي ومصادر الإيرادات وكل معاملة في دفتر واحد.",
  postedTransactions: "المعاملات المالية المُرخّصة",
  recentTransactionsByCategory: "المعاملات الأخيرة حسب الفئة",
  searchTransactions: "ابحث في المعاملات…",
  inventoryDescription: "أدوات نسيجية ومزايايان ومستلزمات صيانة مع تنبيهات إعادة الطلب.",
  trackedItems: "العناصر المتتبعة",
  belowReorderLevel: "تحت مستوى إعادة الطلب",
  stockValue: "قيمة المخزون",
  experiences: "التجارب",
  tourPackages: "الباقات",
  tourDepartures: "المواعيد",
  tourBookings: "الحجوزات",
  toursDescription: "جولات سياحية مختارة — إدارة الباقات والمواعيد وحجوزات النزلاء.",
  analytics: "تحليلات",
  reportsDescription: "أرقام تشغيلية ومالية حية من الممتلك.",
  netProfit: "صافي الربح",
  lowStockItems: "عناصر منخفضة المخزون",
  activeGuests: "النزلاء النشطون",
  dailyRoomRevenue: "إيراد الغرفة اليومي",
  dailyOccupancy: "الإشغال اليومي",
  exportOccupancyCsv: "تصدير تقرير الإشغال",
  noOccupancyData: "لا توجد بيانات إشغال للتصدير",
  inbox: "البريد الوارد",
  system: "النظام",
  notificationsDescription: "كل ما حدث في ممتلكك.",
  unreadNotifications: "غير مقروء",
  emptyNotifications: "لا يوجد هنا",
  availableRooms: "الغرف المتاحة",
  arrivals: "القادمون",
  departures: "المغادرون",
  todaysArrivals: "حالات الوصول اليوم",
  todaysDepartures: "حالات المغادرة اليوم",
  pendingCheckIns: "تسجيلات الوصول المعلقة",
  currentGuests: "النزلاء الحاليون",
  recentReservations: "أحدث الحجوزات",
  activity: "النشاط",
  newReservation: "حجز جديد",

  // Authentication
  signIn: "تسجيل الدخول",
  password: "كلمة المرور",
  role: "الدور الوظيفي",
  manager: "مدير",
  receptionist: "موظف استقبال",
  username: "اسم المستخدم",
  forgotPassword: "هل نسيت كلمة المرور؟",
  rememberMe: "تذكرني",
  verifyCode: "رمز التحقق",
  resendCode: "إعادة إرسال الرمز",

  // Tables and access
  restricted: "هذا القسم مقيّد",
  restrictedBody: "لا تسمح صلاحيات دورك بالوصول إلى هذا القسم. يُرجى طلب الصلاحية من المدير.",
  showing: "عرض",
  results: "نتيجة",
  page: "صفحة",
  ofPages: "من",
  noData: "لا توجد بيانات متاحة",
  tryAgain: "حاول مرة أخرى",

  // Status
  active: "نشط",
  inactive: "غير نشط",
  pending: "قيد الانتظار",
  confirmed: "مؤكد",
  cancelled: "ملغي",
  completed: "مكتمل",
  available: "متاح",
  occupied: "مشغول",
  maintenance: "صيانة",

  // Feedback
  savedSuccessfully: "تم الحفظ بنجاح",
  updatedSuccessfully: "تم التحديث بنجاح",
  deletedSuccessfully: "تم الحذف بنجاح",
  somethingWentWrong: "حدث خطأ ما",
  unexpectedError: "حدث خطأ غير متوقع",
  networkError: "تعذر الاتصال. تحقق من اتصالك بالإنترنت.",
  noPermission: "ليس لديك صلاحية لتنفيذ هذا الإجراء.",
};

export type TKey = keyof typeof en;

export type I18nContextValue = {
  lang: Lang;
  locale: "en-GB" | "ar-EG";
  dir: Direction;
  isRTL: boolean;
  setLang: (language: Lang) => void;
  toggleLanguage: () => void;
  t: (key: TKey) => string;
  tx: (value: string) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function readSavedLanguage(): Lang {
  if (typeof window === "undefined") return "en";

  try {
    const saved = window.localStorage.getItem("hx-lang");
    return saved === "ar" || saved === "en" ? saved : "en";
  } catch {
    return "en";
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readSavedLanguage);

  const dir: Direction = lang === "ar" ? "rtl" : "ltr";
  const locale = lang === "ar" ? "ar-EG" : "en-GB";

  useEffect(() => {
    const root = document.documentElement;

    root.lang = lang;
    root.dir = dir;
    root.dataset["language"] = lang;
    root.dataset["direction"] = dir;

    document.body.lang = lang;
    document.body.dir = dir;
    document.body.dataset["language"] = lang;
    document.body.dataset["direction"] = dir;
  }, [lang, dir]);

  const setLang = useCallback((nextLanguage: Lang) => {
    setLangState(nextLanguage);

    try {
      window.localStorage.setItem("hx-lang", nextLanguage);
    } catch {
      // The language still changes for the current session.
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLang(lang === "en" ? "ar" : "en");
  }, [lang, setLang]);

  const t = useCallback((key: TKey) => (lang === "ar" ? ar : en)[key], [lang]);

  const tx = useCallback(
    (value: string) => {
      if (lang === "en") return value;
      return translateUI(value);
    },
    [lang],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      locale,
      dir,
      isRTL: dir === "rtl",
      setLang,
      toggleLanguage,
      t,
      tx,
    }),
    [lang, locale, dir, setLang, toggleLanguage, t, tx],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error("useI18n must be used inside I18nProvider");
  }

  return context;
}
