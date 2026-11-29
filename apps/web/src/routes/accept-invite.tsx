import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authService, staffService } from "@/services/api";
import { Logo } from "@/components/app/logo";

export const Route = createFileRoute("/accept-invite")({ component: AcceptInvite });
function AcceptInvite() {
  const navigate = useNavigate();
  const token =
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("token") ?? "")
      : "";
  const [form, setForm] = useState({ username: "", first_name: "", last_name: "", password: "" });
  const [saving, setSaving] = useState(false);
  const change = (key: keyof typeof form, value: string) =>
    setForm((old) => ({ ...old, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await staffService.accept({ token, ...form });
      toast.success("Your Hotelix account is ready. Sign in to continue.");
      await navigate({ to: "/login" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not accept invitation");
    } finally {
      setSaving(false);
    }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-7 shadow-xl"
      >
        <Logo />
        <div>
          <h1 className="font-display text-3xl font-semibold">Join your Hotelix team</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your staff login to accept this invitation.
          </p>
        </div>
        {!token ? (
          <p className="text-sm text-destructive">
            Invitation token is missing. Open the complete link from your invitation email.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>First name</Label>
                <Input
                  required
                  value={form.first_name}
                  onChange={(e) => change("first_name", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Last name</Label>
                <Input
                  required
                  value={form.last_name}
                  onChange={(e) => change("last_name", e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Username</Label>
              <Input
                required
                minLength={3}
                value={form.username}
                onChange={(e) => change("username", e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Password</Label>
              <Input
                required
                type="password"
                minLength={12}
                value={form.password}
                onChange={(e) => change("password", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">At least 12 characters.</p>
            </div>
            <Button className="w-full" type="submit" disabled={saving}>
              {saving ? "Creating account…" : "Accept invitation"}
            </Button>
          </>
        )}
      </form>
    </main>
  );
}
