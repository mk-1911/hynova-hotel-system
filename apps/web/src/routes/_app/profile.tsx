import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Camera,
  Loader2,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  UserRound,
  Mail,
  AtSign,
  Phone,
  KeyRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app/page-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authService } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useSession } from "@/lib/session";
import { initials } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";

type ChangeKind = "email" | "username" | "phone";

type PendingChange = {
  kind: ChangeKind;
  challengeId: string;
  newValue: string;
};

type UserSession = {
  id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  ip_address: string | null;
  user_agent: string | null;
  is_current: boolean;
};

export const Route = createFileRoute("/_app/profile")({
  head: pageHead("Account settings", "Manage your Hotelix account and security."),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, setUser } = useSession();
  const { lang, tx } = useI18n();
  const navigate = useNavigate();
  const photoRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(true);

  const refreshSessions = useCallback(async () => {
    setSessionLoading(true);

    try {
      setSessions(await authService.sessions());
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not load sessions")));
    } finally {
      setSessionLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  if (!user) return null;

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const data = new FormData(event.currentTarget);

    setSaving(true);

    try {
      const updated = await authService.updateProfile({
        first_name: String(data.get("first_name") ?? ""),
        last_name: String(data.get("last_name") ?? ""),
      });

      setUser(updated);
      toast.success(tx("Personal details updated"));
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not update profile")));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const current = String(data.get("current_password") ?? "");
    const next = String(data.get("new_password") ?? "");
    const confirmation = String(data.get("confirm_password") ?? "");

    if (next.length < 12) {
      setPasswordError(tx("Use at least 12 characters."));
      return;
    }

    if (next !== confirmation) {
      setPasswordError(tx("The new passwords do not match."));
      return;
    }

    setPasswordError(null);
    setSaving(true);

    try {
      await authService.changePassword(current, next);

      form.reset();

      toast.success(tx("Password changed. Other sessions were signed out."));

      await refreshSessions();
    } catch (error) {
      setPasswordError(errorMessage(error, tx("Could not change password")));
    } finally {
      setSaving(false);
    }
  };

  const requestChange = async (kind: ChangeKind, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const currentPassword = String(data.get("current_password") ?? "");
    const newValue = String(data.get("new_value") ?? "").trim();

    if (!newValue) return;

    setSaving(true);

    try {
      const response =
        kind === "email"
          ? await authService.requestEmailChange(currentPassword, newValue)
          : kind === "username"
            ? await authService.requestUsernameChange(currentPassword, newValue)
            : await authService.requestPhoneChange(currentPassword, newValue);

      setPending({
        kind,
        challengeId: response.challenge_id,
        newValue,
      });

      setOtp("");
      form.reset();

      toast.success(
        `${tx("Verification code sent to")} ${kind === "email" ? newValue : user.email}`,
      );
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not request account change")));
    } finally {
      setSaving(false);
    }
  };

  const verifyChange = async () => {
    if (!pending || otp.length !== 6 || verifying) return;

    setVerifying(true);

    try {
      const updated =
        pending.kind === "email"
          ? await authService.verifyEmailChange(pending.challengeId, otp)
          : pending.kind === "username"
            ? await authService.verifyUsernameChange(pending.challengeId, otp)
            : await authService.verifyPhoneChange(pending.challengeId, otp);

      setUser(updated);
      setPending(null);
      setOtp("");

      toast.success(
        `${tx("Account detail updated")}. ${tx("Other sessions were signed out where required.")}`,
      );

      await refreshSessions();
    } catch (error) {
      toast.error(errorMessage(error, tx("Verification failed")));
    } finally {
      setVerifying(false);
    }
  };

  const uploadPhoto = async (file?: File) => {
    if (!file) return;

    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      toast.error(tx("Choose a PNG, JPEG or WebP image up to 2 MB."));
      return;
    }

    setSaving(true);

    try {
      setUser(await authService.uploadAvatar(file));
      toast.success(tx("Profile photo updated"));
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not upload photo")));
    } finally {
      setSaving(false);

      if (photoRef.current) {
        photoRef.current.value = "";
      }
    }
  };

  const removePhoto = async () => {
    setSaving(true);

    try {
      setUser(await authService.deleteAvatar());
      toast.success(tx("Profile photo removed"));
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not remove photo")));
    } finally {
      setSaving(false);
    }
  };

  const revokeSession = async (id: string) => {
    try {
      const target = sessions.find((session) => session.id === id);

      await authService.revokeSession(id);

      if (target?.is_current) {
        setUser(null);
        await navigate({ to: "/login" });
        return;
      }

      toast.success(tx("Session revoked"));
      await refreshSessions();
    } catch (error) {
      toast.error(errorMessage(error, tx("Could not revoke session")));
    }
  };

  const currentNames = user.name.split(" ");
  const firstName = currentNames.shift() ?? "";
  const lastName = currentNames.join(" ");

  const dateLocale = lang === "ar" ? "ar-EG" : "en-GB";

  return (
    <LocalizedTree lang={lang}>
      <>
        <PageHeader
          eyebrow="Account"
          title="Profile & security"
          description="Manage your identity, sign-in details and active devices."
        />

        <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-6">
            <Panel>
              <div className="flex flex-col items-center p-7 text-center">
                <Avatar className="h-24 w-24 ring-4 ring-gold/30">
                  <AvatarImage
                    src={user.avatarUrl ?? undefined}
                    alt="Profile photo"
                    crossOrigin="use-credentials"
                  />
                  <AvatarFallback className="bg-primary text-xl text-primary-foreground">
                    {initials(user.name)}
                  </AvatarFallback>
                </Avatar>

                <p className="mt-4 font-display text-xl font-semibold">{user.name}</p>

                <p className="text-sm text-muted-foreground">{user.email}</p>

                <p className="mt-2 text-xs uppercase tracking-wider text-gold">
                  {user.roleCode ?? user.role}
                </p>

                <input
                  ref={photoRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(event) => void uploadPhoto(event.target.files?.[0])}
                />

                <div className="mt-5 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => photoRef.current?.click()}
                  >
                    <Camera className="h-4 w-4" />
                    Upload photo
                  </Button>

                  {user.avatarUrl && (
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={saving}
                      onClick={() => void removePhoto()}
                      aria-label="Remove photo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <p className="mt-2 text-xs text-muted-foreground">
                  PNG, JPEG or WebP · Maximum 2 MB
                </p>
              </div>
            </Panel>

            <Panel title="Account identity">
              <div className="space-y-3 p-5 text-sm">
                <div className="flex items-center gap-3">
                  <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">Username</span>
                  <span className="ms-auto min-w-0 truncate font-medium">@{user.username}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">Email</span>
                  <span className="ms-auto max-w-[150px] truncate font-medium">{user.email}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">Phone</span>
                  <span className="ms-auto font-medium">{user.phoneNumber || "Not added"}</span>
                </div>
              </div>
            </Panel>
          </div>

          <div className="space-y-6">
            <Panel title="Personal information">
              <form onSubmit={saveProfile} className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="first_name">First name</Label>
                  <Input
                    id="first_name"
                    name="first_name"
                    required
                    maxLength={125}
                    defaultValue={firstName}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="last_name">Last name</Label>
                  <Input
                    id="last_name"
                    name="last_name"
                    required
                    maxLength={125}
                    defaultValue={lastName}
                  />
                </div>

                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save personal information
                  </Button>
                </div>
              </form>
            </Panel>

            <Panel title="Change password">
              <p className="px-5 pt-4 text-xs text-muted-foreground">
                Your current session stays active. Other active sessions are revoked after a
                successful change.
              </p>

              <form onSubmit={savePassword} className="grid gap-4 p-5">
                {passwordError && (
                  <p role="alert" className="text-sm text-destructive">
                    {passwordError}
                  </p>
                )}

                <div className="space-y-2">
                  <Label htmlFor="current_password">Current password</Label>
                  <Input
                    id="current_password"
                    name="current_password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="new_password">New password</Label>
                    <Input
                      id="new_password"
                      name="new_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirm_password">Confirm new password</Label>
                    <Input
                      id="confirm_password"
                      name="confirm_password"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    <KeyRound className="h-4 w-4" />
                    Update password
                  </Button>
                </div>
              </form>
            </Panel>

            <Panel title="Change email address">
              <p className="px-5 pt-4 text-xs text-muted-foreground">
                The verification code is sent to the new email address. Your current email remains
                active until verification succeeds.
              </p>

              <form
                onSubmit={(event) => void requestChange("email", event)}
                className="grid gap-4 p-5 sm:grid-cols-2"
              >
                <div className="space-y-2">
                  <Label htmlFor="email_new">New email address</Label>
                  <Input
                    id="email_new"
                    name="new_value"
                    type="email"
                    required
                    autoComplete="email"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email_password">Current password</Label>
                  <Input
                    id="email_password"
                    name="current_password"
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </div>

                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    Request email change
                  </Button>
                </div>
              </form>
            </Panel>

            <Panel title="Change username">
              <p className="px-5 pt-4 text-xs text-muted-foreground">
                Requires your current password and a one-time code sent to your account email.
              </p>

              <form
                onSubmit={(event) => void requestChange("username", event)}
                className="grid gap-4 p-5 sm:grid-cols-2"
              >
                <div className="space-y-2">
                  <Label htmlFor="username_new">New username</Label>
                  <Input
                    id="username_new"
                    name="new_value"
                    required
                    minLength={3}
                    maxLength={100}
                    autoComplete="username"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="username_password">Current password</Label>
                  <Input
                    id="username_password"
                    name="current_password"
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </div>

                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    <AtSign className="h-4 w-4" />
                    Request username change
                  </Button>
                </div>
              </form>
            </Panel>

            <Panel title="Change phone number">
              <p className="px-5 pt-4 text-xs text-muted-foreground">
                A one-time code is sent to your existing account email. This verifies account
                access, not independent phone ownership.
              </p>

              <form
                onSubmit={(event) => void requestChange("phone", event)}
                className="grid gap-4 p-5 sm:grid-cols-2"
              >
                <div className="space-y-2">
                  <Label htmlFor="phone_new">New phone number</Label>
                  <Input
                    id="phone_new"
                    name="new_value"
                    type="tel"
                    required
                    autoComplete="tel"
                    defaultValue={user.phoneNumber ?? ""}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone_password">Current password</Label>
                  <Input
                    id="phone_password"
                    name="current_password"
                    type="password"
                    required
                    autoComplete="current-password"
                  />
                </div>

                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={saving}>
                    <Phone className="h-4 w-4" />
                    Request phone change
                  </Button>
                </div>
              </form>
            </Panel>

            {pending && (
              <Panel
                title={
                  pending.kind === "email"
                    ? tx("Verify email change")
                    : pending.kind === "username"
                      ? tx("Verify username change")
                      : tx("Verify phone change")
                }
              >
                <p className="px-5 pt-4 text-xs text-muted-foreground">
                  Enter the 6-digit code sent to{" "}
                  {pending.kind === "email" ? pending.newValue : user.email}.
                </p>

                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <InputOTP maxLength={6} value={otp} onChange={setOtp} dir="ltr" autoFocus>
                    <InputOTPGroup aria-label={tx("Six-digit verification code")}>
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot key={index} index={index} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setPending(null);
                        setOtp("");
                      }}
                    >
                      <X className="h-4 w-4" />
                      Cancel
                    </Button>

                    <Button
                      disabled={otp.length !== 6 || verifying}
                      onClick={() => void verifyChange()}
                    >
                      {verifying && <Loader2 className="h-4 w-4 animate-spin" />}
                      Verify change
                    </Button>
                  </div>
                </div>
              </Panel>
            )}

            <Panel title="Active sessions">
              <p className="px-5 pt-4 text-xs text-muted-foreground">
                Review devices that have accessed your account. Revoking the current session signs
                you out on this device.
              </p>

              <div className="divide-y">
                {sessionLoading ? (
                  <div className="p-5 text-sm text-muted-foreground">Loading sessions…</div>
                ) : sessions.length === 0 ? (
                  <div className="p-5 text-sm text-muted-foreground">No active sessions found.</div>
                ) : (
                  sessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <MonitorSmartphone className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />

                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {session.is_current
                              ? "This device"
                              : session.user_agent?.slice(0, 100) || "Other device"}

                            {session.is_current && (
                              <span className="ms-2 text-xs text-success">Current</span>
                            )}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            {session.ip_address || "IP unavailable"} · Last active{" "}
                            {new Date(session.last_seen_at).toLocaleString(dateLocale)}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            Expires {new Date(session.expires_at).toLocaleString(dateLocale)}
                          </p>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void revokeSession(session.id)}
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Revoke
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        </div>
      </>
    </LocalizedTree>
  );
}
