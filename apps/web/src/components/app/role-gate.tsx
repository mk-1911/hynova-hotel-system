import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./empty-state";
import { useSession } from "@/lib/session";
import { hasPermission } from "@/lib/navigation";
import { useI18n } from "@/lib/i18n";
import type { Permission } from "@/services/types";

export function RoleGate({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { user } = useSession();
  const { t } = useI18n();
  if (user && hasPermission(user, permission)) return <>{children}</>;
  return (
    <div className="rounded-xl border bg-card shadow-card">
      <EmptyState
        icon={ShieldAlert}
        title={t("restricted")}
        body={t("restrictedBody")}
        action={
          <Button asChild variant="outline">
            <Link to="/dashboard">{t("overview")}</Link>
          </Button>
        }
      />
    </div>
  );
}
