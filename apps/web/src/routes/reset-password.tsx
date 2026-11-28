import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Loader2, CheckCircle2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/api";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search["token"] === "string" ? search["token"] : "",
  }),
  head: pageHead("Set new password", "Choose a new Hotelix password."),
  component: Reset,
});

function Reset() {
  const { token } = Route.useSearch();
  const { lang, tx } = useI18n();

  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const schema = z
    .object({
      password: z
        .string()
        .min(12, lang === "ar" ? "استخدم 12 حرفاً على الأقل" : "Use at least 12 characters"),
      confirm: z.string(),
    })
    .refine((data) => data.password === data.confirm, {
      path: ["confirm"],
      message: lang === "ar" ? "كلمتا المرور غير متطابقتين" : "Passwords don't match",
    });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });

  const onSubmit = handleSubmit(async (data) => {
    setError(null);

    try {
      if (!token) {
        throw new Error(
          lang === "ar"
            ? "رابط إعادة تعيين كلمة المرور غير مكتمل. افتح الرابط من بريدك الإلكتروني."
            : "The reset link is missing its token. Open the link from your email.",
        );
      }

      await authService.resetPassword(token, data.password);
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tx("Could not reset password"));
    }
  });

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={tx("Set a new password")}
        subtitle={tx("Choose a strong password you haven't used before.")}
      >
        {done ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-success">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              {tx("Password updated successfully.")}
            </div>

            <Button asChild className="h-11 w-full">
              <Link to="/login">{tx("Continue to sign in")}</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />

            <Field
              label={tx("New password")}
              type="password"
              autoComplete="new-password"
              {...register("password")}
              error={errors.password?.message}
            />

            <Field
              label={tx("Confirm password")}
              type="password"
              autoComplete="new-password"
              {...register("confirm")}
              error={errors.confirm?.message}
            />

            <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {tx("Update password")}
            </Button>
          </form>
        )}
      </AuthLayout>
    </LocalizedTree>
  );
}
