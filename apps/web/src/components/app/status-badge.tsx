import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
const tones: Record<string, string> = {
  confirmed: "bg-info/10 text-info ring-info/20",
  pending: "bg-warning/15 text-warning ring-warning/25",
  checked_in: "bg-success/10 text-success ring-success/20",
  checked_out: "bg-muted text-muted-foreground ring-border",
  cancelled: "bg-destructive/10 text-destructive ring-destructive/20",
  available: "bg-success/10 text-success ring-success/20",
  occupied: "bg-primary/10 text-primary ring-primary/20",
  cleaning: "bg-warning/15 text-warning ring-warning/25",
  maintenance: "bg-destructive/10 text-destructive ring-destructive/20",
  reserved: "bg-accent text-accent-foreground ring-gold/30",
  vip: "bg-gold/20 text-accent-foreground ring-gold/40",
  low: "bg-destructive/10 text-destructive ring-destructive/20",
  ok: "bg-success/10 text-success ring-success/20",
  income: "bg-success/10 text-success ring-success/20",
  expense: "bg-muted text-muted-foreground ring-border",
  issued: "bg-info/10 text-info ring-info/20",
  paid: "bg-success/10 text-success ring-success/20",
  partially_paid: "bg-warning/15 text-warning ring-warning/25",
  draft: "bg-muted text-muted-foreground ring-border",
  no_show: "bg-destructive/10 text-destructive ring-destructive/20",
  voided: "bg-destructive/10 text-destructive ring-destructive/20",
};
const arabicStatuses: Record<string, string> = {
  confirmed: "مؤكد",
  pending: "قيد الانتظار",
  checked_in: "تم تسجيل الوصول",
  checked_out: "تم تسجيل المغادرة",
  cancelled: "ملغي",
  available: "متاحة",
  occupied: "مشغولة",
  cleaning: "قيد التنظيف",
  maintenance: "صيانة",
  reserved: "محجوزة",
  vip: "مميز",
  low: "منخفض",
  ok: "متوفر",
  income: "إيراد",
  expense: "مصروف",
  completed: "مكتمل",
  no_show: "لم يحضر",
  rejected: "مرفوض",
  scheduled: "مجدول",
  boarding: "الصعود",
  in_progress: "قيد التنفيذ",
  delayed: "متأخر",
  active: "نشط",
  inactive: "غير نشط",
  issued: "صادرة",
  paid: "مدفوعة",
  partially_paid: "مدفوعة جزئياً",
  draft: "مسودة",
  voided: "ملغاة",
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { lang } = useI18n();
  const visibleLabel =
    label ??
    (lang === "ar"
      ? (arabicStatuses[status.toLowerCase()] ?? status.replaceAll("_", " "))
      : status.replaceAll("_", " "));
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset",
        tones[status] ?? tones["checked_out"],
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {visibleLabel}
    </span>
  );
}
