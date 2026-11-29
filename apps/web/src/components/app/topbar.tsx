import { queryKeys } from "@/services/query-keys";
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
  const { t, tx, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [readIds, setReadIds] = useState<string[]>([]);
  const [markingAll, setMarkingAll] = useState(false);

  const { data: list = [] } = useQuery({
    queryKey: queryKeys.notifications.forHotel(user?.hotelId),
    queryFn: () => notificationService.list(),
    refetchInterval: 60_000,
    enabled: Boolean(user),
  });

  const { data: unreadData } = useQuery({
    queryKey: queryKeys.notificationsUnread.forOrganization(user?.organizationId),
    queryFn: () => notificationService.unreadCount(),
    refetchInterval: 60_000,
    enabled: Boolean(user),
  });

  if (!user) return null;

  const items = list.map((notification) => ({
    ...notification,
    read: notification.read || readIds.includes(notification.id),
  }));

  const unread = Number(unreadData?.count ?? items.filter((item) => !item.read).length);

  const roleLabel =
    user.role === "manager"
      ? t("manager")
      : user.role === "receptionist"
        ? t("receptionist")
        : tx(user.role);

  const markAllRead = async () => {
    if (!unread || markingAll) return;

    setMarkingAll(true);

    try {
      await notificationService.markAllRead();
      setReadIds(items.map((item) => item.id));
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notificationsUnread.all,
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.forHotel(user.hotelId),
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const openNotification = async (notification: (typeof items)[number]) => {
    if (!notification.read) {
      try {
        await notificationService.markRead(notification.id);
        setReadIds((previous) =>
          previous.includes(notification.id) ? previous : [...previous, notification.id],
        );

        await queryClient.invalidateQueries({
          queryKey: queryKeys.notificationsUnread.all,
        });
      } catch {
        return;
      }
    }

    if (notification.targetPath) {
      navigate({ to: notification.targetPath as never });
    }
  };

  const signOut = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      await queryClient.clear();
      navigate({ to: "/login" });
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 lg:hidden"
          onClick={onMenu}
          aria-label={tx("Open navigation")}
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="min-w-0 max-w-md flex-1">
          <GlobalSearch />
        </div>

        <div className="ms-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            aria-label={lang === "en" ? "التبديل إلى العربية" : "Switch to English"}
            className="gap-1.5 px-2 sm:px-2.5"
          >
            <Languages className="h-4 w-4" />
            <span className="text-xs font-semibold">{lang === "en" ? "عربي" : "EN"}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={theme === "dark" ? tx("Light theme") : tx("Dark theme")}
            title={theme === "dark" ? tx("Light theme") : tx("Dark theme")}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative"
                aria-label={`${t("notifications")} (${unread})`}
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute end-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </Button>
            </PopoverTrigger>

            <PopoverContent
              align="end"
              sideOffset={10}
              className="w-[min(92vw,380px)] overflow-hidden p-0"
            >
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <p className="text-sm font-semibold">
                  {t("notifications")}
                  {unread > 0 && (
                    <span className="ms-2 text-xs font-normal text-muted-foreground">
                      ({unread})
                    </span>
                  )}
                </p>

                <button
                  type="button"
                  disabled={!unread || markingAll}
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {markingAll ? t("loading") : t("markAllRead")}
                </button>
              </div>

              {items.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Bell className="mx-auto mb-3 h-6 w-6 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">{t("noNotifications")}</p>
                </div>
              ) : (
                <ul className="max-h-80 overflow-y-auto">
                  {items.slice(0, 5).map((notification) => (
                    <li key={notification.id}>
                      <button
                        type="button"
                        onClick={() => void openNotification(notification)}
                        className={cn(
                          "flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-muted/60",
                          !notification.read && "bg-accent/30",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                            notification.read ? "bg-transparent" : "bg-gold",
                          )}
                        />

                        <span className="min-w-0 flex-1">
                          {/* Notification content may contain user-generated text.
                              Do not translate it automatically. */}
                          <span className="block truncate text-sm font-medium">
                            {notification.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                            {notification.body}
                          </span>
                          <span className="mt-1 block text-[11px] text-muted-foreground/80">
                            {notification.time}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <Link
                to="/notifications"
                className="block border-t px-4 py-3 text-center text-sm font-medium text-foreground transition-colors hover:bg-muted/60"
              >
                {t("viewAll")}
              </Link>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="ms-1 flex min-w-0 items-center gap-2 rounded-lg py-1 pe-1.5 ps-1 transition-colors hover:bg-muted sm:gap-3 sm:pe-2"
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
                  <span
                    dir="ltr"
                    className="block max-w-[160px] truncate text-xs leading-tight text-muted-foreground"
                  >
                    {user.email}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p dir="ltr" className="truncate text-xs text-muted-foreground text-start">
                  {user.email}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-gold">
                  {roleLabel}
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
                onClick={() => void signOut()}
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
