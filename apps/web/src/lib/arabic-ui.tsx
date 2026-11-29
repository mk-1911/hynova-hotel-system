import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

/**
 * Exact UI translations only.
 * User-entered names, descriptions, property names and other dynamic data
 * should not be translated.
 */
const ARABIC_UI: Record<string, string> = {
  // Authentication and invitations
  "Page not found": "الصفحة غير موجودة",
  "Already have an account?": "لديك حساب بالفعل؟",
  "Sign in": "تسجيل الدخول",
  "New to Hotelix?": "جديد على Hotelix؟",
  "Create an account": "إنشاء حساب",
  "Forgot password?": "هل نسيت كلمة المرور؟",
  "Join your Hotelix team": "انضم إلى فريق Hotelix",
  "Create your staff login to accept this invitation.": "أنشئ حساب الموظف لقبول هذه الدعوة.",
  "Invitation token is missing. Open the complete link from your invitation email.":
    "رمز الدعوة غير موجود. افتح الرابط الكامل الوارد في رسالة الدعوة.",
  Password: "كلمة المرور",
  "At least 12 characters.": "يجب ألا تقل كلمة المرور عن 12 حرفًا.",
  "Accept invitation": "قبول الدعوة",
  "Creating account…": "جارٍ إنشاء الحساب…",
  "Back to sign in": "العودة إلى تسجيل الدخول",
  "Send reset link": "إرسال رابط إعادة التعيين",
  "Verification complete.": "اكتمل التحقق.",
  "The code expires in 5 minutes and can only be used once.":
    "تنتهي صلاحية الرمز خلال 5 دقائق ويمكن استخدامه مرة واحدة فقط.",
  "Verify and sign in": "تحقق وسجّل الدخول",
  "If the code expires, return to sign in and request a new one.":
    "إذا انتهت صلاحية الرمز، فارجع إلى تسجيل الدخول واطلب رمزًا جديدًا.",
  "Password updated successfully.": "تم تحديث كلمة المرور بنجاح.",
  "Continue to sign in": "متابعة إلى تسجيل الدخول",
  "Update password": "تحديث كلمة المرور",
  "Create Hotelix account": "إنشاء حساب Hotelix",
  "Welcome to Hotelix": "مرحبًا بك في Hotelix",
  "A smarter hospitality experience": "تجربة ضيافة أكثر ذكاءً",

  // Tours
  Packages: "الباقات",
  Departures: "مواعيد الانطلاق",
  "Create tour package": "إنشاء باقة سياحية",
  "Package name": "اسم الباقة",
  Destination: "الوجهة",
  "Duration (days)": "المدة (بالأيام)",
  "Base price": "السعر الأساسي",
  Description: "الوصف",
  Active: "نشطة",
  Inactive: "غير نشطة",
  "/person": "/للفرد",
  Deactivate: "إلغاء التفعيل",
  Activate: "تفعيل",
  "Schedule a departure": "جدولة موعد انطلاق",
  "Package ID": "الباقة",
  "Select package": "اختر الباقة",
  "Departure date": "تاريخ الانطلاق",
  "Return date": "تاريخ العودة",
  Capacity: "السعة",
  "Price per person": "السعر للفرد",
  "Schedule departure": "جدولة الانطلاق",
  "Create tour booking": "إنشاء حجز جولة",
  Departure: "موعد الانطلاق",
  "Select departure": "اختر موعد الانطلاق",
  Guest: "النزيل",
  "Select guest": "اختر النزيل",
  "Booking reference": "مرجع الحجز",
  Persons: "عدد الأشخاص",
  "Create booking": "إنشاء الحجز",
  "Edit guests": "تعديل عدد النزلاء",
  Guide: "المرشد",
  Seats: "المقاعد",

  // Profile and security
  Confirm: "تأكيد",
  Cancel: "إلغاء",
  "Current password": "كلمة المرور الحالية",
  "First name": "الاسم الأول",
  "Last name": "اسم العائلة",
  Username: "اسم المستخدم",
  "Upload photo": "رفع صورة",
  "PNG, JPEG or WebP · Maximum 2 MB": "PNG أو JPEG أو WebP · الحد الأقصى 2 ميجابايت",
  "Save personal information": "حفظ المعلومات الشخصية",
  "Your current session stays active. Other active sessions are revoked after a successful change.":
    "ستظل جلستك الحالية نشطة، وسيتم إنهاء الجلسات الأخرى بعد نجاح التغيير.",
  "New password": "كلمة المرور الجديدة",
  "Confirm new password": "تأكيد كلمة المرور الجديدة",
  "New email address": "عنوان البريد الإلكتروني الجديد",
  "Request email change": "طلب تغيير البريد الإلكتروني",
  "Requires your current password and a one-time code sent to your account email.":
    "يتطلب كلمة المرور الحالية ورمز تحقق لمرة واحدة يُرسل إلى بريد حسابك.",
  "New username": "اسم المستخدم الجديد",
  "Request username change": "طلب تغيير اسم المستخدم",
  "New phone number": "رقم الهاتف الجديد",
  "Request phone change": "طلب تغيير رقم الهاتف",
  "Verify change": "تأكيد التغيير",
  "Loading sessions…": "جارٍ تحميل الجلسات…",
  "No active sessions found.": "لا توجد جلسات نشطة.",
  Current: "الحالية",
  Revoke: "إنهاء الجلسة",
  "Account identity": "هوية الحساب",
  "Active sessions": "الجلسات النشطة",
  "Personal information": "المعلومات الشخصية",
  "Profile & security": "الملف الشخصي والأمان",
  "Manage your identity, sign-in details and active devices.":
    "إدارة هويتك وبيانات تسجيل الدخول والأجهزة النشطة.",
  "Your session expired. Sign in again to continue.":
    "انتهت صلاحية الجلسة. سجّل الدخول مرة أخرى للمتابعة.",
  "Expires in": "ينتهي في",
  "This code has expired. Sign in again to request a new one.":
    "انتهت صلاحية الرمز. سجّل الدخول مرة أخرى واطلب رمزًا جديدًا.",
  "Six-digit verification code": "رمز تحقق مكوّن من 6 أرقام",
  "Workspace created": "تم إنشاء مساحة العمل",
  "Your organization and first property are ready.": "تم إنشاء المؤسسة الخاصة بك وممتلكها.",
  "Use this email to sign in and receive a one-time verification code.":
    "استخدم هذا البريد الإلكتروني لتسجيل الدخول واستلام رمز تحقق لمرة واحدة.",
  "Your Hotelix workspace is ready.": "فريق عملك جاهز.",
  "We sent a 6-digit code to the account email for":
    "أرسل لك رمز تحقق مكوّن من 6 أرقام إلى بريد حسابك",
  "Verification failed": "فشل التحقق",
  "Sign in failed": "فشل تسجيل الدخول",

  // Property settings
  "Property name": "اسم المنشأة",
  Address: "العنوان",
  "Check-in time": "موعد تسجيل الوصول",
  "Check-out time": "موعد تسجيل المغادرة",
  Currency: "العملة",
  "Tax rate (%)": "نسبة الضريبة (%)",
  Timezone: "المنطقة الزمنية",
  "Dark mode": "الوضع الداكن",
  "Use a darker interface": "استخدم واجهة داكنة",
  "Arabic interface": "الواجهة العربية",
  "Right-to-left layout": "تخطيط من اليمين إلى اليسار",
  Done: "تم",
  "Permission required": "الصلاحية مطلوبة",
  "Loading saved property settings…": "جارٍ تحميل إعدادات المنشأة المحفوظة…",
  "Read-only access. A user with settings.manage permission is required to change these values.":
    "صلاحية عرض فقط. يلزم مستخدم لديه صلاحية settings.manage لتغيير هذه القيم.",
  "Configure this property, control receptionist access and personalize the interface.":
    "إعداد المنشأة والتحكم في صلاحيات الاستقبال وتخصيص الواجهة.",

  // Dashboard and front desk
  Arrivals: "القادمون",
  "Recent days": "الأيام الأخيرة",
  "Weekly occupancy": "الإشغال الأسبوعي",
  "Nothing scheduled.": "لا توجد مواعيد مجدولة.",
  From: "ابتداءً من",
  "/night": "/لليلة",
  "Export occupancy CSV": "تصدير بيانات الإشغال CSV",
  "A real-time board of every room, grouped by floor.": "لوحة مباشرة لجميع الغرف مصنفة حسب الطابق.",
  "Live operational and financial figures from the selected property.":
    "المؤشرات التشغيلية والمالية المباشرة للمنشأة المحددة.",
  "Process today's arrivals and departures in a single flow.":
    "إدارة وصول ومغادرة اليوم من خلال شاشة واحدة.",
  "Front office · Today": "مكتب الاستقبال · اليوم",
  "Front office": "مكتب الاستقبال",
  "Front desk": "مكتب الاستقبال",
  "Overview · Today": "نظرة عامة · اليوم",
  "Today at a glance": "ملخص اليوم",
  "Daily occupancy": "الإشغال اليومي",
  "Daily room revenue": "إيرادات الغرف اليومية",
  "Room availability": "توفر الغرف",
  "Quick actions": "إجراءات سريعة",
  "Available rooms": "الغرف المتاحة",
  "Today's arrivals": "وصول اليوم",
  "Today's departures": "مغادرة اليوم",
  "Pending check-ins": "تسجيلات الوصول المعلقة",
  "Current guests": "النزلاء الحاليون",
  "Recent reservations": "أحدث الحجوزات",
  "New reservation": "حجز جديد",
  "Check-in & check-out": "تسجيل الوصول والمغادرة",
  "Nothing here": "لا توجد بيانات هنا",
  "Every room, its type, rate and live operational status.":
    "جميع الغرف وأنواعها وأسعارها وحالتها التشغيلية المباشرة.",
  "Choose a room type before saving.": "اختر نوع الغرفة قبل الحفظ.",

  // Reservations and guests
  Guests: "النزلاء",
  "Profiles, preferences and lifetime value for every guest.":
    "ملفات النزلاء وتفضيلاتهم والقيمة الإجمالية لكل نزيل.",
  "Search, filter and manage every booking across direct and OTA channels.":
    "البحث عن الحجوزات وتصفيتها وإدارتها عبر القنوات المباشرة ومنصات الحجز.",
  "Choose dates and a genuinely available room. The booking is saved to Hotelix.":
    "اختر التواريخ وغرفة متاحة فعليًا. سيتم حفظ الحجز في Hotelix.",
  "Create reservation": "إنشاء حجز",
  Booking: "الحجز",
  Bookings: "الحجوزات",
  Stay: "الإقامة",
  Stays: "الإقامات",
  "Last stay": "آخر إقامة",

  // Finance and reports
  Income: "إيراد",
  Expense: "مصروف",
  "Transaction type": "نوع المعاملة",
  "Cash flow, revenue streams and every transaction in one ledger.":
    "التدفقات النقدية ومصادر الإيرادات وجميع المعاملات في سجل واحد.",
  "Recent transactions by category": "أحدث المعاملات حسب الفئة",
  "Booked value": "قيمة الحجوزات",
  Revenue: "الإيرادات",
  Amount: "المبلغ",
  Method: "طريقة الدفع",
  Category: "الفئة",
  "Operational and financial reporting.": "التقارير التشغيلية والمالية.",
  "There is no occupancy data to export": "لا توجد بيانات إشغال لتصديرها",
  "Income this month": "الإيرادات هذا الشهر",
  "Expenses this month": "المصروفات هذا الشهر",
  "Net this month": "صافي هذا الشهر",
  "Net profit": "صافي الربح",
  "Low-stock items": "الأصناف منخفضة المخزون",
  "Tracked items": "الأصناف المسجلة",
  "Below reorder level": "أقل من حد إعادة الطلب",
  "Stock value": "قيمة المخزون",
  "Posted finance transactions": "المعاملات المالية المسجلة",
  "Current reporting period": "الفترة الحالية للتقارير",
  "Selected reporting period": "الفترة المحددة للتقارير",
  "active inventory items": "أصناف مخزون نشطة",
  Reservations: "الحجوزات",
  "Active guests": "النزلاء النشطون",

  // Inventory and warehouses
  "Movement type": "نوع الحركة",
  "Stock in": "إضافة مخزون",
  "Stock out": "صرف مخزون",
  Adjustment: "تسوية مخزون",
  Adjust: "تسوية",
  "Record movement": "تسجيل الحركة",
  "Warehouse name": "اسم المستودع",
  Location: "الموقع",
  "Add warehouse": "إضافة مستودع",
  "Loading warehouses…": "جارٍ تحميل المستودعات…",
  "No warehouses configured for this branch.": "لا توجد مستودعات مهيأة لهذا الفرع.",
  "Add a stock product": "إضافة صنف مخزني",
  "Product name": "اسم الصنف",
  SKU: "رمز الصنف",
  Unit: "الوحدة",
  "Minimum stock": "الحد الأدنى للمخزون",
  "Create product": "إنشاء صنف",
  "Warehouse stock": "مخزون المستودع",
  "Loading stock ledger…": "جارٍ تحميل سجل المخزون…",
  "No product stock has been recorded.": "لم يتم تسجيل مخزون للأصناف بعد.",
  Product: "الصنف",
  "Select product": "اختر الصنف",
  Movement: "الحركة",
  Quantity: "الكمية",
  "Stock level": "مستوى المخزون",
  "Stock movement": "حركة المخزون",
  "Linen, amenities, minibar and maintenance stock with reorder alerts.":
    "مخزون المفروشات والمستلزمات والميني بار والصيانة مع تنبيهات إعادة الطلب.",
  "Unit cost": "تكلفة الوحدة",
  "In stock": "متوفر",
  Reorder: "إعادة طلب",
  Item: "الصنف",
  "Search item or SKU…": "ابحث عن الصنف أو رمز SKU…",

  // Staff and permissions
  "Email address": "البريد الإلكتروني",
  Role: "الدور الوظيفي",
  "Team members": "أعضاء الفريق",
  "Loading team…": "جارٍ تحميل الفريق…",
  "No team members found.": "لم يتم العثور على أعضاء فريق.",
  "Recent invitations": "الدعوات الأخيرة",
  "Loading invitations…": "جارٍ تحميل الدعوات…",
  "No invitations yet.": "لا توجد دعوات حتى الآن.",
  "Select a hotel/branch before inviting staff.": "اختر فندقًا أو فرعًا قبل دعوة الموظفين.",
  "Team access": "إدارة الفريق",
  "Invite a manager or receptionist to this branch. Invitations expire after seven days and can only be accepted once.":
    "ادعُ مديرًا أو موظف استقبال إلى هذا الفرع. تنتهي الدعوة خلال سبعة أيام ويمكن قبولها مرة واحدة فقط.",
  Accepted: "مقبولة",
  Expired: "منتهية الصلاحية",
  You: "أنت",
  Manage: "إدارة",
  "Send invite": "إرسال الدعوة",
  "Sending…": "جارٍ الإرسال…",
  Manager: "مدير",
  Receptionist: "موظف استقبال",
  "Receptionist permissions": "صلاحيات موظف الاستقبال",

  // Branding and navigation
  Hotelix: "Hotelix",
  "Hospitality, orchestrated": "إدارة ضيافة متناغمة",
  "HOSPITALITY, ORCHESTRATED": "الضيافة بتناغم واحترافية",
  "Every detail matters.": "كل تفصيل يصنع الفرق.",
  "Make every stay exceptional.": "اجعل كل إقامة تجربة استثنائية.",
  "A more thoughtful way to manage your property, serve your guests, and bring every part of your hotel operation together.":
    "طريقة أكثر تطورًا لإدارة منشأتك وخدمة نزلائك وربط جميع جوانب عمليات الفندق.",
  "All rights reserved.": "جميع الحقوق محفوظة.",
  "Elegant hotel interior": "تصميم داخلي أنيق لفندق",
  "Hotelix PMS · v3.0": "نظام Hotelix لإدارة الفنادق · الإصدار 3.0",
  "Every arrival, every room and every night — composed with the care of a five-star concierge.":
    "كل وصول وكل غرفة وكل ليلة — تُدار بعناية تليق بخدمة فندقية من فئة خمس نجوم.",
  "Trusted by 340+ independent and boutique hotels.":
    "تحظى بثقة أكثر من 340 فندقًا مستقلًا وفندقًا بوتيكيًا.",
  Navigation: "قائمة التنقل",
  Sidebar: "الشريط الجانبي",
  "Toggle Sidebar": "إظهار أو إخفاء الشريط الجانبي",
  "Displays the mobile sidebar.": "يعرض الشريط الجانبي على الهاتف.",
  "Open navigation": "فتح قائمة التنقل",
  "Main navigation": "قائمة التنقل الرئيسية",
  "Your property": "منشأتك",
  "Select property": "اختر المنشأة",
  Property: "المنشأة",
  "Property switched successfully": "تم التبديل إلى المنشأة بنجاح",
  "Could not switch property. Please try again.": "تعذر التبديل إلى المنشأة. حاول مرة أخرى.",
  Version: "الإصدار",
  "Light theme": "المظهر الفاتح",
  "Dark theme": "المظهر الداكن",
  "Switch to light theme": "التبديل إلى المظهر الفاتح",
  "Switch to dark theme": "التبديل إلى المظهر الداكن",
  "Hide password": "إخفاء كلمة المرور",
  "Show password": "إظهار كلمة المرور",
  Search: "بحث",
  "Search your property": "ابحث داخل منشأتك",
  "Search guests, reservations, rooms, tours, and financial records.":
    "ابحث عن النزلاء والحجوزات والغرف والجولات والسجلات المالية.",
  "Search guests, reservations, rooms, tours…": "ابحث عن النزلاء والحجوزات والغرف والجولات…",
  "Start typing to search": "ابدأ الكتابة للبحث",
  "Try a guest name, reservation code, room number, tour or finance reference.":
    "جرّب اسم نزيل أو رمز حجز أو رقم غرفة أو جولة أو مرجعًا ماليًا.",
  "Searching…": "جارٍ البحث…",
  "Search failed. Please try again.": "فشل البحث. حاول مرة أخرى.",
  "No matches for": "لا توجد نتائج لـ",
  "No matches found for": "لا توجد نتائج مطابقة لـ",
  "Find any guest, reservation, room or tour.": "ابحث عن أي نزيل أو حجز أو غرفة أو جولة.",
  Everywhere: "كل الأقسام",
  Inbox: "صندوق الوارد",
  "All clear": "كل شيء على ما يرام",
  "No notifications": "لا توجد إشعارات",
  "Mark all as read": "تحديد الكل كمقروء",
  "View all": "عرض الكل",
  Management: "الإدارة",
  Operations: "العمليات",
  Relationships: "علاقات النزلاء",
  Experiences: "التجارب",
  Account: "الحساب",
  Analytics: "التحليلات",
  Live: "مباشر",

  // Shared UI
  Save: "حفظ",
  Create: "إنشاء",
  Edit: "تعديل",
  Delete: "حذف",
  Close: "إغلاق",
  Filter: "تصفية",
  Export: "تصدير",
  Previous: "السابق",
  Next: "التالي",
  More: "المزيد",
  "More pages": "صفحات إضافية",
  Rows: "الصفوف",
  All: "الكل",
  of: "من",
  Date: "التاريخ",
  Type: "النوع",
  Status: "الحالة",
  Room: "الغرفة",
  "Room type": "نوع الغرفة",
  Rate: "السعر",
  Total: "الإجمالي",
  Phone: "الهاتف",
  Email: "البريد الإلكتروني",
  Country: "الدولة",
  Floor: "الطابق",
  Pending: "قيد الانتظار",
  Confirmed: "مؤكد",
  Cancelled: "ملغي",
  Completed: "مكتمل",
  "No show": "لم يحضر",
  No_Show: "لم يحضر",
  Rejected: "مرفوض",
  "Checked in": "تم تسجيل الوصول",
  "Checked out": "تم تسجيل المغادرة",
  Occupied: "مشغولة",
  Available: "متاحة",
  Reserved: "محجوزة",
  Cleaning: "قيد التنظيف",
  Maintenance: "صيانة",
  "Out of service": "خارج الخدمة",
  Low: "منخفض",
  "Loading…": "جارٍ التحميل…",
  "Saving…": "جارٍ الحفظ…",
  "Clear filters": "مسح عوامل التصفية",
  "No results match your filters": "لا توجد نتائج تطابق عوامل التصفية",
  "Try a different search term or adjust the filters.": "جرّب كلمة بحث أخرى أو عدّل عوامل التصفية.",

  // Page descriptions
  "Categories, guest capacity and nightly base rates.":
    "الفئات وسعة النزلاء والأسعار الأساسية لليلة.",
  "Curated excursions — manage packages, scheduled departures and guest bookings.":
    "الرحلات المختارة — إدارة الباقات ومواعيد الانطلاق وحجوزات النزلاء.",
  "Everything that happened across your property.": "كل ما يحدث داخل منشأتك.",
  "Add guest": "إضافة نزيل",
  "Create a guest profile in your organization.": "إنشاء ملف نزيل في مؤسستك.",
  "Full name": "الاسم الكامل",
  "Enter guest's full name": "أدخل الاسم الكامل للنزيل",
  "Phone number": "رقم الهاتف",
  "Enter phone number": "أدخل رقم الهاتف",
  "Name and phone number are required.": "الاسم ورقم الهاتف مطلوبان.",
  "Guest created successfully.": "تم إنشاء النزيل بنجاح.",
  "Could not create guest.": "تعذر إنشاء النزيل.",
  "Add room type": "إضافة نوع غرفة",
  "Define a room category and its nightly base rate.": "حدد فئة الغرفة وسعرها الأساسي لليلة.",
  "Room type name": "اسم نوع الغرفة",
  "Guest capacity": "سعة النزلاء",
  "Base rate": "السعر الأساسي",
  "Optional room type description": "وصف اختياري لنوع الغرفة",
  "Add room": "إضافة غرفة",
  "Add a room to the selected property.": "إضافة غرفة إلى المنشأة المحددة.",
  "Room number": "رقم الغرفة",
  "Enter a room number.": "أدخل رقم الغرفة.",
  "Floor number": "رقم الطابق",
  "Enter a valid floor number.": "أدخل رقم طابق صحيحًا.",
  "Select a room type": "اختر نوع الغرفة",
  "Loading room types…": "جارٍ تحميل أنواع الغرف…",
  "Could not load room types. Close and reopen this dialog to retry.":
    "تعذر تحميل أنواع الغرف. أغلق هذه النافذة وافتحها مجددًا للمحاولة.",
  "Create a room type before adding rooms.": "أنشئ نوع غرفة قبل إضافة الغرف.",
  "Add inventory item": "إضافة صنف مخزني",
  "Set opening stock and its reorder threshold.": "حدد المخزون الافتتاحي وحد إعادة الطلب.",
  "Item name": "اسم الصنف",
  "Enter a valid base rate.": "أدخل سعرًا أساسيًا صحيحًا.",
  "Enter valid room type name and capacity.": "أدخل اسم نوع غرفة وسعة صحيحة.",
  "Room type created successfully.": "تم إنشاء نوع الغرفة بنجاح.",
  "Room created successfully.": "تم إنشاء الغرفة بنجاح.",
  "Inventory item created successfully.": "تم إنشاء الصنف المخزني بنجاح.",
};

/**
 * Translate exact phrases and a small number of known dynamic UI patterns.
 * Leading and trailing whitespace are preserved.
 */
export function translateUI(value: string): string {
  if (!value) return value;

  const trimmed = value.trim();
  if (!trimmed) return value;

  const translated = ARABIC_UI[trimmed];

  if (translated !== undefined) {
    return value.replace(trimmed, translated);
  }

  // Dynamic interface messages
  if (trimmed.startsWith("Expires ")) {
    return value.replace(trimmed, `تنتهي الصلاحية ${trimmed.slice("Expires ".length)}`);
  }

  if (trimmed.startsWith("No matches for ")) {
    return value.replace(trimmed, `لا توجد نتائج لـ ${trimmed.slice("No matches for ".length)}`);
  }

  if (trimmed.startsWith("Enter the 6-digit code sent to ")) {
    return value.replace(
      trimmed,
      `أدخل رمز التحقق المكون من 6 أرقام المرسل إلى ${trimmed.slice("Enter the 6-digit code sent to ".length)}`,
    );
  }

  if (trimmed.startsWith("Floor ")) {
    return value.replace(trimmed, `الطابق ${trimmed.slice(6)}`);
  }

  if (trimmed.startsWith("min ")) {
    return value.replace(trimmed, `الحد الأدنى ${trimmed.slice(4)}`);
  }

  if (trimmed.startsWith("Stock movement · ")) {
    return value.replace(trimmed, `حركة المخزون · ${trimmed.slice("Stock movement · ".length)}`);
  }

  const roomStatusMatch = trimmed.match(/^Room (.+) status$/);

  if (roomStatusMatch) {
    return value.replace(trimmed, `حالة الغرفة ${roomStatusMatch[1]}`);
  }

  if (trimmed.startsWith("Current quantity: ")) {
    return value.replace(trimmed, `الكمية الحالية: ${trimmed.slice("Current quantity: ".length)}`);
  }

  if (trimmed.endsWith(" rooms")) {
    return value.replace(trimmed, `${trimmed.slice(0, -6)} غرف`);
  }

  if (trimmed.startsWith("If an account exists for ")) {
    return value.replace(
      trimmed,
      `إذا كان هناك حساب مرتبط بـ ${trimmed.slice("If an account exists for ".length)}`,
    );
  }

  if (trimmed.startsWith(", a reset link is on its way.")) {
    return value.replace(trimmed, "، فقد تم إرسال رابط إعادة التعيين.");
  }

  return value;
}

const TRANSLATABLE_PROPS = [
  "placeholder",
  "aria-label",
  "title",
  "alt",
  "label",
  "description",
  "body",
  "eyebrow",
  "heading",
  "emptyLabel",
  "emptyTitle",
  "searchPlaceholder",
] as const;

/**
 * Recursively translates exact UI strings in a React tree.
 *
 * This is a compatibility layer for existing pages.
 * For new components, prefer useI18n().t() or useI18n().tx()
 * directly rather than relying on automatic tree translation.
 */
export function LocalizedTree({ lang, children }: { lang: "en" | "ar"; children: ReactNode }) {
  if (lang !== "ar") {
    return <>{children}</>;
  }

  const walk = (node: ReactNode): ReactNode => {
    if (typeof node === "string") {
      return translateUI(node);
    }

    if (typeof node === "number" || node == null || typeof node === "boolean") {
      return node;
    }

    if (Array.isArray(node)) {
      return node.map((child, index) => {
        const translatedChild = walk(child);

        if (isValidElement(translatedChild) && translatedChild.key == null) {
          return cloneElement(translatedChild, { key: index });
        }

        return translatedChild;
      });
    }

    if (!isValidElement(node)) {
      return node;
    }

    const props = node.props as Record<string, unknown>;
    const nextProps: Record<string, unknown> = {};

    for (const key of TRANSLATABLE_PROPS) {
      const propValue = props[key];

      if (typeof propValue === "string") {
        nextProps[key] = translateUI(propValue);
      }
    }

    if (props["children"] !== undefined) {
      nextProps["children"] = walk(props["children"] as ReactNode);
    }

    return cloneElement(node as ReactElement<Record<string, unknown>>, nextProps);
  };

  return <>{walk(children)}</>;
}
