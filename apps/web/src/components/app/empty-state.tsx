import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon: Icon, title, body, action, className }: EmptyStateProps) {
  const { tx } = useI18n();

  return (
    <div
      className={cn(
        "flex min-h-[240px] flex-col items-center justify-center px-6 py-14 text-center",
        className,
      )}
      role="status"
    >
      <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-gold/25 bg-accent text-accent-foreground shadow-sm">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>

      <h3 className="font-display text-xl font-semibold tracking-tight text-foreground">
        {tx(title)}
      </h3>

      {body && <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{tx(body)}</p>}

      {action && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{action}</div>
      )}
    </div>
  );
}
