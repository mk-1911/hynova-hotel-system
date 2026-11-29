import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/app/auth-layout";
import { Field, FormError } from "@/components/app/form-field";
import { Button } from "@/components/ui/button";
import { authService } from "@/services/api";
import { useI18n } from "@/lib/i18n";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/login")({
  head: pageHead("Sign in", "Sign in to your Hotelix workspace."),
  component: Login,
});
const schema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or username").max(255),
  password: z.string().min(1, "Password is required"),
});

function Login() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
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
    try {
      const result = await authService.login(identifier, password);
      navigate({
        to: "/verify-email",
        search: { challengeId: result.challenge_id, email: identifier },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed");
    }
  });
  return (
    <AuthLayout
      title={t("welcomeBack")}
      subtitle="Sign in to your Hotelix workspace."
      footer={
        <>
          New to Hotelix?{" "}
          <Link
            to="/register"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field
          label="Email or username"
          autoComplete="username"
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
              Forgot password?
            </Link>
          </div>
        </div>
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("signIn")}
        </Button>
      </form>
    </AuthLayout>
  );
}
