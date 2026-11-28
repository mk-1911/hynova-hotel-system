import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, MailCheck, CheckCircle2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authService } from "@/services/api";
import { useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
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
  const { lang, tx } = useI18n();
  const navigate = useNavigate();
  const { setUser } = useSession();

  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!done) return;

    const timer = window.setTimeout(() => {
      void navigate({ to: "/dashboard" });
    }, 700);

    return () => window.clearTimeout(timer);
  }, [done, navigate]);

  const submit = async () => {
    if (loading) return;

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
      setError(cause instanceof Error ? cause.message : tx("Verification failed"));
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
            <div className="flex items-center gap-3 rounded-lg bg-accent px-4 py-3 text-sm text-accent-foreground">
              <MailCheck className="h-4 w-4 shrink-0" />
              {tx("The code expires in 5 minutes and can only be used once.")}
            </div>

            <FormError message={error} />

            <InputOTP
              maxLength={6}
              value={code}
              onChange={setCode}
              onComplete={() => void submit()}
              containerClassName="justify-center"
              dir="ltr"
            >
              <InputOTPGroup>
                {Array.from({ length: 6 }, (_, index) => (
                  <InputOTPSlot key={index} index={index} className="h-12 w-12 text-lg" />
                ))}
              </InputOTPGroup>
            </InputOTP>

            <Button
              className="h-11 w-full"
              onClick={() => void submit()}
              disabled={loading || code.length !== 6}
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
