import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bell, Menu, Moon, Sun, Languages, User, Settings, LogOut, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GlobalSearch } from "./global-search";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { useSession } from "@/lib/session";
import { hasPermission } from "@/lib/navigation";
import { authService, notificationService } from "@/services/api";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: list = [] } = useQuery({
    queryKey: ["notifications", user?.hotelId],
    queryFn: notificationService.list,
    refetchInterval: 60_000,
  });
  const { data: unreadData } = useQuery({
    queryKey: ["notifications-unread-count", user?.organizationId],
    queryFn: notificationService.unreadCount,
    refetchInterval: 60_000,
  });
  const [readIds, setReadIds] = useState<string[]>([]);
  const items = list.map((n) => ({ ...n, read: n.read || readIds.includes(n.id) }));
  const unread = Number(unreadData?.count ?? items.filter((n) => !n.read).length);
  if (!user) return null;

  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 lg:hidden"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="min-w-0 max-w-md flex-1">
          <GlobalSearch />
        </div>
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            aria-label={t("language")}
            className="gap-1.5 px-2.5"
          >
            <Languages className="h-4 w-4" />
            <span className="hidden text-xs font-semibold sm:inline">
              {lang === "en" ? "عربي" : "EN"}
            </span>
          </Button>
          <Button variant="ghost" size="icon" onClick={toggle} aria-label={t("theme")}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                aria-label={`${t("notifications")} (${unread})`}
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute end-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 font-numbers text-[10px] font-bold text-gold-foreground">
                    {unread}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <p className="text-sm font-semibold">{t("notifications")}</p>
                <button
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
                  disabled={!unread}
                  onClick={async () => {
                    try {
                      await notificationService.markAllRead();
                      setReadIds(items.map((i) => i.id));
                      await qc.invalidateQueries({ queryKey: ["notifications-unread-count"] });
                    } catch {
                      /* query refresh will preserve unread state */
                    }
                  }}
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {t("markAllRead")}
                </button>
              </div>
              <ul className="max-h-80 overflow-y-auto">
                {items.slice(0, 5).map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={async () => {
                        if (!n.read) {
                          try {
                            await notificationService.markRead(n.id);
                            setReadIds((p) => [...p, n.id]);
                            await qc.invalidateQueries({
                              queryKey: ["notifications-unread-count"],
                            });
                          } catch {
                            return;
                          }
                        }
                        if (n.targetPath) navigate({ to: n.targetPath as never });
                      }}
                      className={cn(
                        "flex w-full gap-3 px-4 py-3 text-start transition-colors hover:bg-muted/60",
                        !n.read && "bg-accent/40",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          n.read ? "bg-transparent" : "bg-gold",
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{n.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {n.body}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground/80">
                          {n.time}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Link
                to="/notifications"
                className="block border-t px-4 py-2.5 text-center text-sm font-medium text-foreground hover:bg-muted/60"
              >
                {t("viewAll")}
              </Link>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="ms-1 flex min-w-0 items-center gap-3 rounded-lg py-1 pe-2 ps-1 transition-colors hover:bg-muted"
                aria-label={t("profile")}
              >
                <Avatar className="h-9 w-9 shrink-0 ring-2 ring-gold/40">
                  {user.avatarUrl && (
                    <AvatarImage src={user.avatarUrl} alt="" crossOrigin="use-credentials" />
                  )}
                  <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
                    {initials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden min-w-0 text-start md:block">
                  <span className="block max-w-[160px] truncate text-sm font-medium leading-tight">
                    {user.name}
                  </span>
                  <span className="block max-w-[160px] truncate text-xs leading-tight text-muted-foreground">
                    {user.email}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                <p className="mt-1 text-[11px] uppercase tracking-wider text-gold">
                  {t(user.role)}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/profile">
                  <User className="h-4 w-4" />
                  {t("profile")}
                </Link>
              </DropdownMenuItem>
              {hasPermission(user, "settings") && (
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <Settings className="h-4 w-4" />
                    {t("settings")}
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={async () => {
                  try {
                    await authService.logout();
                  } finally {
                    setUser(null);
                    navigate({ to: "/login" });
                  }
                }}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="h-4 w-4" />
                {t("signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
