import { forwardRef, useId, useState, type InputHTMLAttributes } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  // `| undefined` is explicit so callers can pass `errors.x?.message` under
  // exactOptionalPropertyTypes.
  error?: string | undefined;
  hint?: string | undefined;
};

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, error, hint, id, type = "text", className, disabled, ...rest }, ref) => {
    const generatedId = useId();
    const fieldId = id ?? rest.name ?? generatedId;
    const errorId = `${fieldId}-error`;
    const hintId = `${fieldId}-hint`;

    const [showPassword, setShowPassword] = useState(false);
    const { tx } = useI18n();

    const isPassword = type === "password";
    const inputType = isPassword && showPassword ? "text" : type;

    const describedBy =
      [error ? errorId : null, !error && hint ? hintId : null, rest["aria-describedby"]]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={fieldId} className={cn("text-sm font-medium", error && "text-destructive")}>
          {label}
          {rest.required && (
            <span className="ms-1 text-destructive" aria-hidden="true">
              *
            </span>
          )}
        </Label>

        <div className="relative">
          <Input
            {...rest}
            ref={ref}
            id={fieldId}
            type={inputType}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={cn(
              "h-11 min-w-0 rounded-lg bg-background",
              isPassword && "pe-11",
              error && "border-destructive focus-visible:ring-destructive/30",
              className,
            )}
          />

          {isPassword && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-e-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              aria-label={showPassword ? tx("Hide password") : tx("Show password")}
              aria-pressed={showPassword}
              aria-controls={fieldId}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>

        {error ? (
          <p id={errorId} className="flex items-start gap-1.5 text-xs leading-5 text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs leading-5 text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

Field.displayName = "Field";

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 leading-5">{message}</span>
    </div>
  );
}
