import { Link, useRouterState } from "@tanstack/react-router";
import { Logo } from "./logo";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { navFor } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { hotelService } from "@/services/api";
import { useQueryClient } from "@tanstack/react-query";

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const { user, refreshUser } = useSession();
  const queryClient = useQueryClient();
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (!user) return null;
  const items = navFor(user);
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-6 pb-6 pt-7">
        <Logo tone="light" />
      </div>
      <div className="mx-4 mb-5 rounded-lg border border-sidebar-border bg-sidebar-accent/60 px-3 py-2.5">
        <p className="text-[11px] uppercase tracking-[0.18em] text-sidebar-primary">
          {user.role === "manager" ? t("management") : t("operations")}
        </p>
        {user.hotels.length > 1 ? (
          <select
            aria-label="Select hotel"
            className="mt-1 w-full truncate bg-transparent text-sm text-sidebar-accent-foreground outline-none"
            value={user.hotelId ?? ""}
            onChange={async (event) => {
              hotelService.switch(event.target.value);
              await refreshUser();
              await queryClient.invalidateQueries();
            }}
          >
            {user.hotels.map((hotel) => (
              <option key={hotel.id} value={hotel.id} className="text-foreground">
                {hotel.name}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-0.5 truncate text-sm text-sidebar-accent-foreground">
            {user.hotelName ?? "Your property"}
          </p>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
        {items.map((item) => {
          const active = path === item.to || path.startsWith(`${item.to}/`);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={cn(
                "group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              {active && (
                <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-sidebar-primary" />
              )}
              <item.icon
                className={cn("h-4 w-4 shrink-0", active ? "text-sidebar-primary" : "opacity-70")}
              />
              <span className="truncate">{t(item.key)}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border px-6 py-4 text-xs text-sidebar-foreground/50">
        Hotelix PMS · v3.0
      </div>
    </div>
  );
}
