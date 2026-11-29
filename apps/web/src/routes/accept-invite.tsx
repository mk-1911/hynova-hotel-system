import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService, staffService } from "@/services/api";
import { errorMessage } from "@/services/http";
import { useI18n } from "@/lib/i18n";
import { LocalizedTree } from "@/lib/arabic-ui";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/accept-invite")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search["token"] === "string" ? search["token"] : "",
  }),
  head: pageHead("Accept invitation", "Join your Hotelix team."),
  component: AcceptInvite,
});

function AcceptInvite() {
  const { token } = Route.useSearch();
  const { lang, tx } = useI18n();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const schema = z
    .object({
      first_name: z.string().trim().min(1).max(125),
      last_name: z.string().trim().min(1).max(125),
      username: z
        .string()
        .trim()
        .min(3)
        .max(100)
        .regex(
          /^[A-Za-z0-9_.-]+$/,
          lang === "ar"
            ? "استخدم الحروف والأرقام والنقاط والشرطات والشرطة السفلية فقط"
            : "Use letters, numbers, periods, underscores or hyphens",
        ),
      password: z
        .string()
        .min(12, lang === "ar" ? "استخدم 12 حرفاً على الأقل" : "Use at least 12 characters")
        .max(128),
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
    defaultValues: { first_name: "", last_name: "", username: "", password: "", confirm: "" },
  });

  const onSubmit = handleSubmit(async ({ confirm: _confirm, ...payload }) => {
    setError(null);

    try {
      await staffService.accept({ token, ...payload });
      toast.success(tx("Your Hotelix account is ready. Sign in to continue."));
      await navigate({ to: "/login" });
    } catch (cause) {
      setError(errorMessage(cause, tx("Could not accept invitation")));
    }
  });

  return (
    <LocalizedTree lang={lang}>
      <AuthLayout
        title={tx("Join your Hotelix team")}
        subtitle={tx("Create your staff login to accept this invitation.")}
        footer={
          <Link to="/login" className="hover:underline">
            {tx("Back to sign in")}
          </Link>
        }
      >
        {!token ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
          >
            {tx("Invitation token is missing. Open the complete link from your invitation email.")}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <FormError message={error} />

            <div className="grid gap-4 sm:grid-cols-2">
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
              {tx("Accept invitation")}
            </Button>
          </form>
        )}
      </AuthLayout>
    </LocalizedTree>
  );
}
