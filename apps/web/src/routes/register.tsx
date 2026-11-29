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
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/register")({
  head: pageHead("Create account", "Create your Hotelix workspace."),
  component: Register,
});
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
        "Use letters, numbers, periods, underscores or hyphens",
      ),
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(12, "Use at least 12 characters"),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    path: ["confirm"],
    message: "Passwords don't match",
  });

function Register() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const onSubmit = handleSubmit(async ({ confirm: _confirm, ...payload }) => {
    setError(null);
    try {
      await authService.register(payload);
      navigate({ to: "/login" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Registration failed");
    }
  });
  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="Register your organization and first property in Hotelix."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-foreground hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Organization name"
            {...register("organization_name")}
            error={errors.organization_name?.message}
          />
          <Field
            label="Organization phone"
            type="tel"
            {...register("organization_phone")}
            error={errors.organization_phone?.message}
          />
          <Field
            label="Hotel name"
            {...register("hotel_name")}
            error={errors.hotel_name?.message}
          />
          <Field
            label="Branch name"
            {...register("branch_name")}
            error={errors.branch_name?.message}
          />
          <Field
            label="First name"
            autoComplete="given-name"
            {...register("first_name")}
            error={errors.first_name?.message}
          />
          <Field
            label="Last name"
            autoComplete="family-name"
            {...register("last_name")}
            error={errors.last_name?.message}
          />
        </div>
        <Field
          label="Username"
          autoComplete="username"
          {...register("username")}
          error={errors.username?.message}
        />
        <Field
          label="Work email"
          type="email"
          autoComplete="email"
          {...register("email")}
          error={errors.email?.message}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 12 characters"
          {...register("password")}
          error={errors.password?.message}
        />
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          {...register("confirm")}
          error={errors.confirm?.message}
        />
        <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Create Hotelix account
        </Button>
      </form>
    </AuthLayout>
  );
}
