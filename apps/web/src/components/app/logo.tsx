import { cn } from "@/lib/utils";
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden>
      <rect width="32" height="32" rx="7" className="fill-gold" />
      <path
        d="M10 8v16M22 8v16M10 16h12"
        className="stroke-gold-foreground"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="16" cy="9" r="1.6" className="fill-gold-foreground" />
    </svg>
  );
}
export function Logo({
  className,
  tone = "default",
}: {
  className?: string;
  tone?: "default" | "light";
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span
        className={cn(
          "font-display text-2xl font-semibold tracking-tight",
          tone === "light" ? "text-sidebar-accent-foreground" : "text-foreground",
        )}
      >
        Hotelix
      </span>
    </div>
  );
}
