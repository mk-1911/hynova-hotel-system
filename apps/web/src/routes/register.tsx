import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, type ReactNode } from "react";
import { Building2, Loader2, UserRound } from "lucide-react";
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
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const strength = passwordStrength(watch("password") ?? "");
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
      wide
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
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <FormError message={error} />
        <Section
          icon={<Building2 className="h-4 w-4" />}
          number="1"
          title="Your property"
          description="Organization, hotel and first branch"
        >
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
        </Section>
        <Section
          icon={<UserRound className="h-4 w-4" />}
          number="2"
          title="Your account"
          description="You will be the owner of this workspace"
        >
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
          <div className="space-y-2">
            <Field
              label="Password"
              type="password"
              autoComplete="new-password"
              hint="At least 12 characters"
              {...register("password")}
              error={errors.password?.message}
            />
            <div className="flex items-center gap-2" aria-label="Password strength">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`h-1.5 flex-1 rounded-full ${
                      n <= strength.score ? strength.color : "bg-muted"
                    }`}
                  />
                ))}
              </div>
              <span className="w-16 text-end text-xs text-muted-foreground">
                {strength.score > 0 ? strength.label : ""}
              </span>
            </div>
          </div>
          <Field
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            {...register("confirm")}
            error={errors.confirm?.message}
          />
        </Section>
        <Button type="submit" className="h-12 w-full text-base" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Create Hotelix account
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Staff join later by invitation from Settings.
        </p>
      </form>
    </AuthLayout>
  );
}

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "", color: "" };
  let score = 0;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Weak", "Weak", "Fair", "Good", "Strong"];
  const colors = ["bg-destructive", "bg-destructive", "bg-warning", "bg-gold", "bg-success"];
  return { score: Math.max(score, 1), label: labels[score]!, color: colors[score]! };
}

function Section({
  icon,
  number,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  number: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-card">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-gold">
          {icon}
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold leading-tight text-foreground">
            <span className="font-numbers me-2 text-sm text-muted-foreground">{number}</span>
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
