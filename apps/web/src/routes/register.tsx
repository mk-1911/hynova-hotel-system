import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/register")({
  head: pageHead("Create account", "Create your Hotelix workspace."),
  component: Register,
});

function Register() {
  const { lang, tx } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ message: string; email: string } | null>(null);

  const schema = z
    .object({
      organization_name: z.string().trim().min(2).max(150),
      organization_phone: z.string().trim().min(7).max(30),
      hotel_name: z.string().trim().min(2).max(150),
      branch_name: z.string().trim().min(2).max(150),
      first_name: z.string().trim().min(1).max(100),
      last_name: z.string().trim().min(1).max(100),
      username: z
        .string()
        .trim()
        .min(3)
        .max(80)
        .regex(
          /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/,
          lang === "ar"
            ? "استخدم الحروف والأرقام والنقاط والشرطات والشرطة السفلية فقط"
            : "Use letters, numbers, periods, underscores or hyphens",
        ),
      email: z
        .string()
        .trim()
        .email(lang === "ar" ? "أدخل بريداً إلكترونياً صحيحاً" : "Enter a valid email address"),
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

  const onSubmit = handleSubmit(async ({ confirm: _confirm, ...payload }) => {
    setError(null);

    try {
      const result = await authService.register(payload);
      setCreated({ message: result.message, email: payload.email });
    } catch (cause) {
      setError(errorMessage(cause, tx("Registration failed")));
    }
  });

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={created ? tx("Workspace created") : tx("Create your workspace")}
        subtitle={
          created
            ? tx("Your organization and first property are ready.")
            : tx("Register your organization and first property in Hotelix.")
        }
        footer={
          <>
            {tx("Already have an account?")}{" "}
            <Link to="/login" className="font-medium text-foreground hover:underline">
              {tx("Sign in")}
            </Link>
          </>
        }
      >
        {created ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm text-success">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-medium">{created.message}</p>
                <p className="text-success/90">
                  {tx("Use this email to sign in and receive a one-time verification code.")}{" "}
                  <strong dir="ltr" className="break-all">
                    {created.email}
                  </strong>
                </p>
              </div>
            </div>

            <Button asChild className="h-11 w-full">
              <Link to="/login">{tx("Continue to sign in")}</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={tx("Organization name")}
                {...register("organization_name")}
                error={errors.organization_name?.message}
              />

              <Field
                label={tx("Organization phone")}
                type="tel"
                dir="ltr"
                {...register("organization_phone")}
                error={errors.organization_phone?.message}
              />

              <Field
                label={tx("Hotel name")}
                {...register("hotel_name")}
                error={errors.hotel_name?.message}
              />

              <Field
                label={tx("Branch name")}
                {...register("branch_name")}
                error={errors.branch_name?.message}
              />

              <Field
                label={tx("First name")}
                autoComplete="given-name"
                {...register("first_name")}
                error={errors.first_name?.message}
              />

              <Field
                label={tx("Last name")}
                autoComplete="family-name"
                {...register("last_name")}
                error={errors.last_name?.message}
              />
            </div>

            <Field
              label={tx("Username")}
              autoComplete="username"
              dir="ltr"
              {...register("username")}
              error={errors.username?.message}
            />

            <Field
              label={tx("Work email")}
              type="email"
              autoComplete="email"
              dir="ltr"
              {...register("email")}
              error={errors.email?.message}
            />

            <Field
              label={tx("Password")}
              type="password"
              autoComplete="new-password"
              hint={tx("At least 12 characters")}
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
              {tx("Create Hotelix account")}
            </Button>
          </form>
        )}
      </AuthLayout>
    </LocalizedTree>
  );
}
