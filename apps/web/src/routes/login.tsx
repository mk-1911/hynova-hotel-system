import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/api";
import { errorMessage, isRateLimited } from "@/services/http";
import { useSession, SESSION_EXPIRED_KEY } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/login")({
  head: pageHead("Sign in", "Sign in to your Hotelix workspace."),
  component: Login,
});

function Login() {
  const { t, lang, tx } = useI18n();
  const navigate = useNavigate();
  const { user, ready } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  // The session provider flags an expired cookie; show it once, then clear it.
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_EXPIRED_KEY) === "1") {
        window.sessionStorage.removeItem(SESSION_EXPIRED_KEY);
        setExpired(true);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Already signed in: never show a second login form.
  useEffect(() => {
    if (ready && user) void navigate({ to: "/dashboard" });
  }, [ready, user, navigate]);

  const schema = z.object({
    identifier: z
      .string()
      .trim()
      .min(
        1,
        lang === "ar" ? "أدخل البريد الإلكتروني أو اسم المستخدم" : "Enter your email or username",
      )
      .max(255),
    password: z.string().min(1, lang === "ar" ? "كلمة المرور مطلوبة" : "Password is required"),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: "", password: "" },
  });

  const onSubmit = handleSubmit(async ({ identifier, password }) => {
    setError(null);
    setExpired(false);

    try {
      const result = await authService.login(identifier, password);

      await navigate({
        to: "/verify-email",
        search: {
          challengeId: result.challenge_id,
          // Only a real address can be shown back; a username would be misleading.
          email: identifier.includes("@") ? identifier : "",
        },
      });
    } catch (cause) {
      setError(
        isRateLimited(cause)
          ? tx("Too many attempts. Wait a few minutes before trying again.")
          : errorMessage(cause, tx("Sign in failed")),
      );
    }
  });

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={tx("Welcome back")}
        subtitle={tx("Sign in to your Hotelix workspace.")}
        footer={
          <>
            {tx("New to Hotelix?")}{" "}
            <Link
              to="/register"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {tx("Create an account")}
            </Link>
          </>
        }
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {expired && (
            <div
              role="status"
              className="rounded-lg border border-gold/30 bg-gold/5 px-3.5 py-3 text-sm text-foreground"
            >
              {tx("Your session expired. Sign in again to continue.")}
            </div>
          )}

          <FormError message={error} />

          <Field
            label={tx("Email or username")}
            autoComplete="username"
            dir="auto"
            {...register("identifier")}
            error={errors.identifier?.message}
          />

          <div>
            <Field
              label={t("password")}
              type="password"
              autoComplete="current-password"
              {...register("password")}
              error={errors.password?.message}
            />

            <div className="mt-3 flex justify-end text-sm">
              <Link
                to="/forgot-password"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                {tx("Forgot password?")}
              </Link>
            </div>
          </div>

          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("signIn")}
          </Button>
        </form>
      </AuthLayout>
    </LocalizedTree>
  );
}
