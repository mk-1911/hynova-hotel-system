import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, MailCheck, CheckCircle2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authService } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

/** Matches the backend OTP lifetime (5 minutes). */
const OTP_TTL_SECONDS = 5 * 60;

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>) => ({
    email: typeof search["email"] === "string" ? search["email"] : "",
    challengeId: typeof search["challengeId"] === "string" ? search["challengeId"] : "",
  }),
  head: pageHead("Verify sign-in", "Confirm your Hotelix sign-in."),
  component: Verify,
});

function formatCountdown(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function Verify() {
  const { email, challengeId } = Route.useSearch();
  const { lang, tx } = useI18n();
  const navigate = useNavigate();
  const { setUser } = useSession();

  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(OTP_TTL_SECONDS);

  const expired = secondsLeft === 0;

  useEffect(() => {
    if (done) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [done]);

  useEffect(() => {
    if (!done) return;

    const timer = window.setTimeout(() => {
      void navigate({ to: "/dashboard" });
    }, 700);

    return () => window.clearTimeout(timer);
  }, [done, navigate]);

  const submit = async () => {
    if (loading || expired) return;

    if (!challengeId) {
      setError(
        lang === "ar"
          ? "جلسة التحقق غير موجودة. ارجع إلى تسجيل الدخول."
          : "Your verification session is missing. Return to sign in.",
      );
      return;
    }

    if (code.length !== 6) {
      setError(lang === "ar" ? "أدخل الأرقام الستة كاملة" : "Enter all 6 digits");
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const user = await authService.verifyOtp(challengeId, code);

      setUser(user);
      setDone(true);
    } catch (cause) {
      setError(errorMessage(cause, tx("Verification failed")));
    } finally {
      setLoading(false);
    }
  };

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={done ? tx("You're signed in") : tx("Verify your sign-in")}
        subtitle={
          done
            ? tx("Your Hotelix workspace is ready.")
            : `${tx("We sent a 6-digit code to the account email for")} ${email || tx("your account")}.`
        }
        footer={
          !done ? (
            <Link to="/login" className="hover:underline">
              {tx("Back to sign in")}
            </Link>
          ) : undefined
        }
      >
        {done ? (
          <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-success">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            {tx("Verification complete.")}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5 rounded-lg bg-accent px-4 py-3 text-sm text-accent-foreground">
              <p className="flex items-center gap-3">
                <MailCheck className="h-4 w-4 shrink-0" />
                {tx("The code expires in 5 minutes and can only be used once.")}
              </p>
              <p className="ps-7 text-xs">
                {expired ? (
                  tx("This code has expired. Sign in again to request a new one.")
                ) : (
                  <>
                    {tx("Expires in")}{" "}
                    <span dir="ltr" className="font-medium tabular-nums">
                      {formatCountdown(secondsLeft)}
                    </span>
                  </>
                )}
              </p>
            </div>

            <FormError message={error} />

            <div role="group" aria-label={tx("Six-digit verification code")}>
              <InputOTP
                maxLength={6}
                value={code}
                onChange={setCode}
                onComplete={() => void submit()}
                containerClassName="justify-center"
                dir="ltr"
                autoFocus
                disabled={expired || loading}
                aria-label={tx("Six-digit verification code")}
              >
                <InputOTPGroup>
                  {Array.from({ length: 6 }, (_, index) => (
                    <InputOTPSlot key={index} index={index} className="h-12 w-12 text-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>

            <Button
              className="h-11 w-full"
              onClick={() => void submit()}
              disabled={loading || code.length !== 6 || expired}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {tx("Verify and sign in")}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {tx("If the code expires, return to sign in and request a new one.")}
            </p>
          </div>
        )}
      </AuthLayout>
    </LocalizedTree>
  );
}
