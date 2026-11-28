import { useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { Logo } from "./logo";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { navFor } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { hotelService } from "@/services/api";

type SidebarNavProps = {
  onNavigate?: () => void;
};

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  const { t, tx } = useI18n();
  const { user, refreshUser } = useSession();
  const queryClient = useQueryClient();

  const [switchingHotel, setSwitchingHotel] = useState(false);

  const path = useRouterState({
    select: (state) => state.location.pathname,
  });

  if (!user) return null;

  const items = navFor(user);
  const hotels = user.hotels ?? [];

  const handleHotelChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const hotelId = event.target.value;

    if (!hotelId || hotelId === user.hotelId || switchingHotel) return;

    setSwitchingHotel(true);

    try {
      await hotelService.switch(hotelId);
      await refreshUser();
      await queryClient.invalidateQueries();

      toast.success(tx("Property switched successfully"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : tx("Could not switch property. Please try again."),
      );
    } finally {
      setSwitchingHotel(false);
    }
  };

  return (
    <aside className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-6 pb-7 pt-7">
        <Logo tone="light" />
      </div>

      <div className="mx-4 mb-6 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-sidebar-primary">
          {user.role === "manager" ? t("management") : t("operations")}
        </p>

        {hotels.length > 1 ? (
          <div className="relative">
            <select
              aria-label={tx("Select property")}
              className="h-10 w-full appearance-none truncate rounded-md bg-transparent pe-8 ps-1 text-sm font-medium text-sidebar-accent-foreground outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:cursor-wait disabled:opacity-60"
              value={user.hotelId ?? ""}
              onChange={handleHotelChange}
              disabled={switchingHotel}
            >
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id} className="bg-background text-foreground">
                  {hotel.name}
                </option>
              ))}
            </select>

            <span className="pointer-events-none absolute inset-y-0 end-1 flex items-center text-sidebar-foreground/60">
              {switchingHotel ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </div>
        ) : (
          <p className="truncate text-sm font-medium text-sidebar-accent-foreground">
            {user.hotelName || hotels[0]?.name || tx("Your property")}
          </p>
        )}
      </div>

      <nav
        className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4"
        aria-label={tx("Main navigation")}
      >
        {items.map((item) => {
          const active = path === item.to || path.startsWith(`${item.to}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-200",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-sidebar-primary"
                />
              )}

              <Icon
                aria-hidden="true"
                className={cn(
                  "h-[18px] w-[18px] shrink-0 transition-colors",
                  active
                    ? "text-sidebar-primary"
                    : "text-sidebar-foreground/60 group-hover:text-sidebar-accent-foreground",
                )}
              />

              <span className="min-w-0 truncate">{t(item.key)}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-sidebar-border px-6 py-4">
        <p className="text-[11px] font-medium tracking-wide text-sidebar-foreground/40">
          HOTELIX PMS
        </p>
        <p className="mt-0.5 text-[10px] text-sidebar-foreground/30">{tx("Version")} 3.0</p>
      </div>
    </aside>
  );
}
