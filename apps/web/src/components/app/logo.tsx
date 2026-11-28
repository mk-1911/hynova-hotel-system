import { cn } from "@/lib/utils";

type LogoMarkProps = {
  className?: string;
};

type LogoProps = {
  className?: string;
  tone?: "default" | "light";
};

export function LogoMark({ className }: LogoMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("h-9 w-9 shrink-0", className)}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Hotelix"
    >
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="11"
        className="fill-gold"
      />

      <path
        d="M12 11V29M28 11V29M12 20H28"
        className="stroke-gold-foreground"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M20 11V29"
        className="stroke-gold-foreground"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.45"
      />

      <circle
        cx="20"
        cy="8.5"
        r="1.5"
        className="fill-gold-foreground"
      />
    </svg>
  );
}

export function Logo({
  className,
  tone = "default",
}: LogoProps) {
  return (
    <div
      className={cn(
        "inline-flex min-w-0 items-center gap-2.5",
        className,
      )}
      aria-label="Hotelix"
    >
      <LogoMark />

      <span
        className={cn(
          "font-display text-[25px] font-semibold leading-none tracking-[-0.045em]",
          tone === "light"
            ? "text-sidebar-accent-foreground"
            : "text-foreground",
        )}
      >
        Hotelix
      </span>
    </div>
  );
}