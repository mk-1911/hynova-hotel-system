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
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/forgot-password")({
  head: pageHead("Forgot password", "Reset your Hotelix password."),
  component: Forgot,
});
const schema = z.object({ email: z.string().trim().email("Enter a valid email address") });

function Forgot() {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async (d) => {
    setError(null);
    try {
      await authService.forgotPassword(d.email);
      setSent(d.email);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not request a reset link");
    }
  });
  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send a secure reset link."
      footer={
        <Link to="/login" className="hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-4">
          <div className="flex gap-3 rounded-lg border border-success/30 bg-success/5 p-4 text-sm">
            <MailCheck className="h-5 w-5 shrink-0 text-success" />
            <p>
              If an account exists for <strong>{sent}</strong>, a reset link is on its way.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            {...register("email")}
            error={errors.email?.message}
          />
          <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
