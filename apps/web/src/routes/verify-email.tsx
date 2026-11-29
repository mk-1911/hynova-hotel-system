import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Loader2, MailCheck, CheckCircle2, ShieldCheck, KeyRound, Languages, Moon, Sun } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { authService } from "@/services/api";
import { useSession } from "@/lib/session";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>) => ({
    email: typeof search["email"] === "string" ? search["email"] : "",
    challengeId: typeof search["challengeId"] === "string" ? search["challengeId"] : "",
  }),
  head: pageHead("Verify sign-in", "Confirm your Hotelix sign-in."),
  component: Verify,
});

function Verify() {
  const { email, challengeId } = Route.useSearch();
  const navigate = useNavigate();
  const { setUser } = useSession();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!challengeId) {
      setError("Your verification session is missing. Return to sign in.");
      return;
    }
    if (code.length !== 6) {
      setError("Enter all 6 digits");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const user = await authService.verifyOtp(challengeId, code);
      setUser(user);
      setDone(true);
      setTimeout(() => navigate({ to: "/dashboard" }), 700);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };
  if (done)
    return (
      <AuthLayout title="You're signed in" subtitle="Your Hotelix workspace is ready.">
        <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-success">
          <CheckCircle2 className="h-5 w-5" />
          Verification complete.
        </div>
      </AuthLayout>
    );
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-background px-5 py-10">
      <div className="absolute end-4 top-4 flex gap-1">
        <OtpPreferences />
      </div>
      <section className="w-full max-w-[460px] animate-in fade-in slide-in-from-bottom-2 rounded-[22px] border border-gold/30 bg-card px-8 py-12 text-center shadow-[0_24px_70px_rgba(17,28,50,0.09)] duration-500 sm:px-11">
        <div className="mx-auto mb-6 flex h-[68px] w-[68px] items-center justify-center rounded-[20px] border border-gold/30 bg-gold/10 text-gold">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <span className="mb-3 block text-[0.69rem] font-extrabold uppercase tracking-[0.17em] text-gold">
          Security verification
        </span>
        <h1 className="font-display text-3xl font-semibold leading-snug text-foreground">
          Verify your sign-in
        </h1>
        <p className="mx-auto mb-8 mt-3 max-w-[340px] text-sm leading-relaxed text-muted-foreground">
          {`We sent a 6-digit code to the account email for ${email || "your account"}.`}
        </p>
        <form
          className="space-y-5 text-start"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-2.5">
            <Label htmlFor="otp-code" className="text-sm font-bold">
              Verification code
            </Label>
            {/* dir="ltr" on the wrapper and the input keeps digits in typed order in Arabic (RTL) mode. */}
            <div
              dir="ltr"
              className="flex min-h-[60px] items-center gap-3 rounded-xl border border-input bg-muted/40 px-4 text-gold transition focus-within:border-gold focus-within:bg-background focus-within:ring-4 focus-within:ring-gold/15"
            >
              <KeyRound className="h-[18px] w-[18px] shrink-0" />
              <input
                id="otp-code"
                dir="ltr"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setError(null);
                }}
                onPaste={(event) => {
                  event.preventDefault();
                  const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                  setCode(pasted);
                  setError(null);
                }}
                placeholder="000000"
                aria-label="Verification code"
                aria-invalid={!!error}
                autoFocus
                className="h-14 w-full min-w-0 border-0 bg-transparent p-0 text-center font-mono text-2xl font-bold tracking-[0.45em] text-foreground outline-none placeholder:text-muted-foreground/40"
                style={{ direction: "ltr", unicodeBidi: "plaintext" }}
              />
            </div>
          </div>
          <FormError message={error} />
          <Button type="submit" className="h-12 w-full" disabled={loading || code.length !== 6}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}Verify and sign in
          </Button>
        </form>
        <p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <MailCheck className="h-3.5 w-3.5" />
          The code expires in 5 minutes and can only be used once.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          Back to sign in
        </Link>
      </section>
    </main>
  );
}

function OtpPreferences() {
  const { lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
        <Languages className="h-4 w-4" />
        {lang === "en" ? "عربي" : "EN"}
      </Button>
      <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>
    </>
  );
}
