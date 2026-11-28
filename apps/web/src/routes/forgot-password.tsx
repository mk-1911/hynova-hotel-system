import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/api";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/forgot-password")({
  head: pageHead("Forgot password", "Reset your Hotelix password."),
  component: Forgot,
});

function Forgot() {
  const { lang, tx } = useI18n();
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const schema = z.object({
    email: z
      .string()
      .trim()
      .email(lang === "ar" ? "أدخل بريداً إلكترونياً صحيحاً" : "Enter a valid email address"),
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
      await authService.forgotPassword(data.email);
      setSent(data.email);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tx("Could not request a reset link"));
    }
  });

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={tx("Reset your password")}
        subtitle={tx("Enter your email and we'll send a secure reset link.")}
        footer={
          <Link to="/login" className="hover:underline">
            {tx("Back to sign in")}
          </Link>
        }
      >
        {sent ? (
          <div className="space-y-4">
            <div className="flex gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm">
              <MailCheck className="h-5 w-5 shrink-0 text-success" />
              <p>
                {tx("If an account exists for")}{" "}
                <strong dir="ltr" className="break-all">
                  {sent}
                </strong>
                {tx(", a reset link is on its way.")}
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />

            <Field
              label={tx("Email")}
              type="email"
              autoComplete="email"
              dir="ltr"
              {...register("email")}
              error={errors.email?.message}
            />

            <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {tx("Send reset link")}
            </Button>
          </form>
        )}
      </AuthLayout>
    </LocalizedTree>
  );
}
