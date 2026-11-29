import { queryKeys } from "@/services/query-keys";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BellOff, CalendarCheck, DoorOpen, Server, Wallet, CheckCheck } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { notificationService } from "@/services/api";
import { pageHead } from "@/lib/head";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

export const Route = createFileRoute("/_app/notifications")({
  head: pageHead("Notifications", "Notification history."),
  component: Page,
});
const icons = { reservation: CalendarCheck, checkin: DoorOpen, system: Server, finance: Wallet };

function Page() {
  const { user } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: queryKeys.notifications.forHotel(user?.hotelId),
    queryFn: () => notificationService.list(),
  });
  const { lang, t } = useI18n();
  const [tab, setTab] = useState("all");
  const [read, setRead] = useState<string[]>([]);
  const items = data
    .map((n) => ({ ...n, read: n.read || read.includes(n.id) }))
    .filter((n) => tab === "all" || (tab === "unread" ? !n.read : n.kind === tab));

  const tabs = [
    { value: "all", label: t("all") },
    { value: "unread", label: t("unreadNotifications") },
    { value: "reservation", label: t("reservations") },
    { value: "checkin", label: t("todaysArrivals") },
    { value: "finance", label: t("finance") },
    { value: "system", label: t("system") },
  ];
  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow={t("inbox")}
          title={t("notifications")}
          description={t("notificationsDescription")}
          actions={
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await notificationService.markAllRead();
                  setRead(data.map((d) => d.id));
                  await qc.invalidateQueries({
                    queryKey: queryKeys.notificationsUnread.all,
                  });
                  await qc.invalidateQueries({
                    queryKey: queryKeys.notifications.forHotel(user?.hotelId),
                  });
                } catch {
                  /* keep unread state if persistence fails */
                }
              }}
            >
              <CheckCheck className="h-4 w-4" />
              {t("markAllRead")}
            </Button>
          }
        />
        <Tabs value={tab} onValueChange={setTab} className="mb-4">
          <TabsList className="flex-wrap h-auto">
            {tabs.map((tabItem) => (
              <TabsTrigger key={tabItem.value} value={tabItem.value} className="capitalize">
                {tabItem.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Panel>
          {isLoading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={BellOff}
              title={t("emptyNotifications")}
              body={t("noNotifications")}
            />
          ) : (
            <ul className="divide-y">
              {items.map((n) => {
                const Icon = icons[n.kind];
                return (
                  <li key={n.id}>
                    <button
                      onClick={async () => {
                        if (!n.read) {
                          try {
                            await notificationService.markRead(n.id);
                            setRead((r) => [...r, n.id]);
                            await qc.invalidateQueries({
                              queryKey: queryKeys.notificationsUnread.all,
                            });
                          } catch {
                            return;
                          }
                        }
                        if (n.targetPath) navigate({ to: n.targetPath as never });
                      }}
                      className={cn(
                        "flex w-full gap-4 p-5 text-start transition-colors hover:bg-muted/40",
                        !n.read && "bg-accent/30",
                      )}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary">
                        <Icon className="h-4 w-4 text-gold" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium">{n.title}</span>
                          {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-gold" />}
                        </span>
                        <span className="block text-sm text-muted-foreground">{n.body}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{n.time}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </>
    </LocalizedTree>
  );
}
