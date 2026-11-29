import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | undefined;
  hint?: string;
};
export const Field = forwardRef<HTMLInputElement, Props>(
  ({ label, error, hint, id, type, className, ...rest }, ref) => {
    const [show, setShow] = useState(false);
    const fid = id ?? rest.name;
    const isPw = type === "password";
    return (
      <div className="space-y-1.5">
        <Label htmlFor={fid} className="text-sm font-medium">
          {label}
        </Label>
        <div className="relative">
          <Input
            ref={ref}
            id={fid}
            type={isPw && show ? "text" : type}
            aria-invalid={!!error}
            aria-describedby={error ? `${fid}-err` : undefined}
            className={cn(
              "h-11",
              isPw && "pe-10",
              error && "border-destructive focus-visible:ring-destructive/30",
              className,
            )}
            {...rest}
          />
          {isPw && (
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
        </div>
        {error ? (
          <p id={`${fid}-err`} className="flex items-center gap-1 text-xs text-destructive">
            <AlertCircle className="h-3.5 w-3.5" />
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    );
  },
);
Field.displayName = "Field";

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
    >
      <AlertCircle className="h-4 w-4 shrink-0" />
      {message}
    </div>
  );
}
