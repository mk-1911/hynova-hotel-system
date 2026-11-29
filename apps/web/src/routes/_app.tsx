import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SidebarNav } from "@/components/app/app-sidebar";
import { Topbar } from "@/components/app/topbar";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_app")({ component: AppLayout });

function AppLayout() {
  const { user, ready } = useSession();
  const { dir } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (ready && !user) navigate({ to: "/login" });
  }, [ready, user, navigate]);

  if (!ready || !user)
    return (
      <div className="p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-64 w-full" />
      </div>
    );

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
      >
        Skip to main content
      </a>
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-64 lg:block">
        <SidebarNav />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={dir === "rtl" ? "right" : "left"} className="w-72 border-0 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarNav onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="lg:ps-64">
        <Topbar onMenu={() => setOpen(true)} />
        <main id="main-content" className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8 animate-in fade-in duration-300">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
