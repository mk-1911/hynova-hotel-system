import type { ReactNode } from "react";
import { Moon, Sun, Languages } from "lucide-react";
import heroImg from "@/assets/auth-hero.jpg";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  wide = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const { lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy lg:block">
        <img
          src={heroImg}
          alt="Hotel lobby in warm evening light"
          className="absolute inset-0 h-full w-full object-cover opacity-80"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-linear-to-t from-navy via-navy/40 to-navy/10" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo tone="light" />
          <div className="max-w-md">
            <p className="mb-3 text-xs uppercase tracking-[0.25em] text-gold">
              Hospitality, orchestrated
            </p>
            <blockquote className="font-display text-4xl leading-tight text-ivory">
              "Every arrival, every room and every night — composed with the care of a five-star
              concierge."
            </blockquote>
            <p className="mt-6 text-sm text-ivory/70">
              Trusted by 340+ independent and boutique hotels.
            </p>
          </div>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo className="lg:invisible" />
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
              <Languages className="h-4 w-4" />
              {lang === "en" ? "عربي" : "EN"}
            </Button>
            <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <div className={`mx-auto flex w-full ${wide ? "max-w-2xl" : "max-w-sm"} flex-1 flex-col justify-center py-10 animate-in fade-in slide-in-from-bottom-2 duration-500`}>
          <h1 className="font-display text-4xl font-semibold text-foreground">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
