import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app/page-header";
import { RoleGate } from "@/components/app/role-gate";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { useTheme } from "@/lib/theme";
import { pageHead } from "@/lib/head";
import { hotelSettingsService } from "@/services/api";
import { useSession } from "@/lib/session";
import type { Permission } from "@/services/types";
import { StaffInvitations } from "@/components/app/staff-invitations";

export const Route = createFileRoute("/_app/settings")({
  head: pageHead("Settings", "Property and access settings."),
  component: () => (
    <RoleGate permission="settings">
      <Page />
    </RoleGate>
  ),
});

const perms: { key: Permission; label: string; desc: string }[] = [
  { key: "tours", label: "Tours", desc: "View and manage tour operations" },
  { key: "finance", label: "Finance", desc: "View financial information" },
  { key: "reports", label: "Reports", desc: "Access analytics and reports" },
  { key: "inventory", label: "Inventory", desc: "View stock levels" },
  { key: "settings", label: "Settings", desc: "View property settings" },
];

type SettingsState = {
  hotel_name: string;
  address: string;
  check_in_time: string;
  check_out_time: string;
  currency: string;
  timezone: string;
  tax_rate: number;
};

const defaults: SettingsState = {
  hotel_name: "",
  address: "",
  check_in_time: "14:00",
  check_out_time: "12:00",
  currency: "EGP",
  timezone: "Africa/Cairo",
  tax_rate: 0,
};

function Page() {
  const { lang, setLang, tx } = useI18n();
  const { theme, toggle } = useTheme();
  const { user } = useSession();

  const canManageSettings = user?.permissionCodes.includes("settings.manage") ?? false;
  const canManageUsers = user?.permissionCodes.includes("users.manage") ?? false;

  const [settings, setSettings] = useState<SettingsState>(defaults);
  const [granted, setGranted] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permissionsAvailable, setPermissionsAvailable] = useState(true);

  useEffect(() => {
    let active = true;

    const loadSettings = async () => {
      const [propertyResult, accessResult] = await Promise.allSettled([
        hotelSettingsService.get(),
        hotelSettingsService.getReceptionistPermissions(),
      ]);

      if (!active) return;

      if (propertyResult.status === "fulfilled") {
        setSettings({
          ...defaults,
          ...(propertyResult.value.settings as Partial<SettingsState>),
        });
      } else {
        toast.error(
          propertyResult.reason instanceof Error
            ? propertyResult.reason.message
            : tx("Could not load property settings"),
        );
      }

      if (accessResult.status === "fulfilled") {
        setGranted(
          accessResult.value.permissions.filter((value): value is Permission =>
            perms.some((permission) => permission.key === value),
          ),
        );
      } else {
        setPermissionsAvailable(false);
      }

      setLoading(false);
    };

    void loadSettings();

    return () => {
      active = false;
    };
  }, [tx]);

  const update = (key: keyof SettingsState, value: string | number) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const saveSettings = async () => {
    if (!canManageSettings || saving || loading) return;

    setSaving(true);

    try {
      const result = await hotelSettingsService.update(
        settings as unknown as Record<string, unknown>,
      );

      setSettings({
        ...defaults,
        ...(result.settings as Partial<SettingsState>),
      });

      toast.success(tx("Property settings saved to the database"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx("Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = async (permission: Permission, enabled: boolean) => {
    const previous = granted;

    const next = enabled
      ? [...previous, permission]
      : previous.filter((value) => value !== permission);

    setGranted(next);

    try {
      await hotelSettingsService.updateReceptionistPermissions(next);
      toast.success(tx("Receptionist permissions updated"));
    } catch (error) {
      setGranted(previous);

      toast.error(error instanceof Error ? error.message : tx("Could not update permissions"));
    }
  };

  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Management"
          title="Settings"
          description="Configure this property, control receptionist access and personalize the interface."
          actions={
            canManageSettings ? (
              <Button onClick={() => void saveSettings()} disabled={saving || loading}>
                {saving ? "Saving…" : "Save property settings"}
              </Button>
            ) : undefined
          }
        />

        {canManageUsers && (
          <div className="mb-6">
            <StaffInvitations />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Property details">
            <div className="grid gap-4 p-5">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading saved property settings…</p>
              ) : (
                <>
                  {!canManageSettings && (
                    <p className="text-xs text-muted-foreground">
                      Read-only access. A user with settings.manage permission is required to change
                      these values.
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="hotel_name">Property name</Label>
                    <Input
                      id="hotel_name"
                      disabled={!canManageSettings}
                      value={settings.hotel_name}
                      onChange={(event) => update("hotel_name", event.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="address">Address</Label>
                    <Input
                      id="address"
                      disabled={!canManageSettings}
                      value={settings.address}
                      onChange={(event) => update("address", event.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="check_in_time">Check-in time</Label>
                      <Input
                        id="check_in_time"
                        disabled={!canManageSettings}
                        type="time"
                        value={settings.check_in_time}
                        onChange={(event) => update("check_in_time", event.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="check_out_time">Check-out time</Label>
                      <Input
                        id="check_out_time"
                        disabled={!canManageSettings}
                        type="time"
                        value={settings.check_out_time}
                        onChange={(event) => update("check_out_time", event.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="currency">Currency</Label>
                      <Input
                        id="currency"
                        disabled={!canManageSettings}
                        maxLength={3}
                        value={settings.currency}
                        onChange={(event) => update("currency", event.target.value.toUpperCase())}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="tax_rate">Tax rate (%)</Label>
                      <Input
                        id="tax_rate"
                        disabled={!canManageSettings}
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={settings.tax_rate}
                        onChange={(event) => update("tax_rate", Number(event.target.value))}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="timezone">Timezone</Label>
                    <Input
                      id="timezone"
                      disabled={!canManageSettings}
                      value={settings.timezone}
                      onChange={(event) => update("timezone", event.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
          </Panel>

          <div className="space-y-6">
            <Panel title="Receptionist permissions">
              {!permissionsAvailable ? (
                <p className="p-5 text-sm text-muted-foreground">
                  Your account cannot manage role permissions, or this organization has no
                  receptionist role configured. A user with the roles.manage permission must
                  configure this section.
                </p>
              ) : (
                <ul className="divide-y">
                  {perms.map((permission) => (
                    <li
                      key={permission.key}
                      className="flex items-center justify-between gap-4 px-5 py-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{permission.label}</p>
                        <p className="text-xs text-muted-foreground">{permission.desc}</p>
                      </div>

                      <Switch
                        checked={granted.includes(permission.key)}
                        onCheckedChange={(checked) =>
                          void togglePermission(permission.key, checked)
                        }
                        aria-label={permission.label}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Appearance">
              <div className="divide-y">
                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium">Dark mode</p>
                    <p className="text-xs text-muted-foreground">Use a darker interface</p>
                  </div>

                  <Switch
                    checked={theme === "dark"}
                    onCheckedChange={toggle}
                    aria-label="Dark mode"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium">Arabic interface</p>
                    <p className="text-xs text-muted-foreground">Right-to-left layout</p>
                  </div>

                  <Switch
                    checked={lang === "ar"}
                    onCheckedChange={(checked) => setLang(checked ? "ar" : "en")}
                    aria-label="Arabic"
                  />
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </>
    </LocalizedTree>
  );
}
