import type { ReactNode } from "react";
import { Languages, Moon, Sun, Sparkles } from "lucide-react";

import heroImg from "@/assets/auth-hero.jpg";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

type AuthLayoutProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const isArabic = lang === "ar";

  return (
    <div
      className="relative grid min-h-screen bg-background lg:grid-cols-[1.05fr_0.95fr]"
      dir={isArabic ? "rtl" : "ltr"}
    >
      <aside className="relative hidden min-h-screen overflow-hidden bg-navy lg:block">
        <img
          src={heroImg}
          alt="Elegant hotel interior"
          className="absolute inset-0 h-full w-full object-cover"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-navy/35 via-navy/35 to-navy/95" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy/20 to-transparent" />

        <div className="relative z-10 flex min-h-screen flex-col justify-between p-10 xl:p-14">
          <Logo tone="light" />

          <div className="max-w-xl pb-8">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide text-white/85 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              <span>HOSPITALITY, ORCHESTRATED</span>
            </div>

            <h2 className="font-display text-4xl font-semibold leading-[1.15] tracking-tight text-white xl:text-5xl">
              Every detail matters.
              <span className="mt-2 block text-gold">Make every stay exceptional.</span>
            </h2>

            <p className="mt-6 max-w-md text-sm leading-7 text-white/70 xl:text-base">
              A more thoughtful way to manage your property, serve your guests, and bring every part
              of your hotel operation together.
            </p>

            <div className="mt-10 flex items-center gap-3">
              <span className="h-px w-10 bg-gold/80" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">
                Hotelix Property Management
              </span>
            </div>
          </div>

          <p className="text-xs text-white/40">
            © {new Date().getFullYear()} Hotelix. All rights reserved.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col px-5 py-6 sm:px-10 sm:py-8 xl:px-16">
        <header className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <Logo />
          </div>

          <div className="ms-auto flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLang(isArabic ? "en" : "ar")}
              className="gap-2 rounded-lg px-3"
              aria-label={isArabic ? "Switch to English" : "التبديل إلى العربية"}
            >
              <Languages className="h-4 w-4" />
              <span>{isArabic ? "EN" : "عربي"}</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggle}
              className="rounded-lg"
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <section
          className={cn(
            "mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10",
            "animate-in fade-in slide-in-from-bottom-2 duration-500",
          )}
        >
          <div className="mb-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
              {isArabic ? "مرحباً بك في Hotelix" : "Welcome to Hotelix"}
            </p>

            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {title}
            </h1>

            <p className="mt-3 text-sm leading-6 text-muted-foreground">{subtitle}</p>
          </div>

          <div className="w-full">{children}</div>

          {footer && (
            <div className="mt-8 border-t border-border/70 pt-6 text-center text-sm text-muted-foreground">
              {footer}
            </div>
          )}
        </section>

        <footer className="py-3 text-center text-[11px] text-muted-foreground/60">
          {isArabic ? "تجربة ضيافة أكثر ذكاءً" : "A smarter hospitality experience"}
        </footer>
      </main>
    </div>
  );
}
