import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { HandCoins, Smartphone, Sprout } from "lucide-react";
import { setLocale } from "../server/auth";
import { useT } from "../i18n/react";
import type { Locale } from "../i18n";

/** Large, thumb-friendly language switch — Sinhala is the default. */
function LanguageSwitch({ locale }: { locale: Locale }) {
  const router = useRouter();
  async function choose(next: Locale) {
    if (next === locale) return;
    await setLocale({ data: next });
    await router.invalidate();
  }
  const base =
    "min-h-9 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex rounded-full border border-border bg-card p-1 shadow-sm"
    >
      {(
        [
          ["si", "සිංහල"],
          ["en", "English"],
        ] as const
      ).map(([code, label]) => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          onClick={() => void choose(code)}
          className={`${base} ${
            locale === code
              ? "bg-brand text-brand-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Shared sign-in / sign-up layout. The form comes first on phones; on desktop a
 * calm, viewport-height story panel (whole photo, never cropped) sits beside a
 * focused form card so nothing needs scrolling.
 */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { t, locale } = useT();
  const perks = [
    { icon: Sprout, label: t.auth.perk1 },
    { icon: Smartphone, label: t.auth.perk2 },
    { icon: HandCoins, label: t.auth.perk3 },
  ];

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-hidden bg-muted/60 px-12 py-10 lg:flex xl:px-16">
        <img src="/logo.png" alt="FlowerMarket.lk" className="h-14 w-auto self-start" />
        <div className="max-w-md">
          <p className="text-lg font-bold text-brand">{t.auth.heroKicker}</p>
          <h1 className="mt-2 text-3xl font-black leading-[1.35] text-[#0f3d22] xl:text-4xl xl:leading-[1.35]">
            {t.auth.heroTitle}
          </h1>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-start">
          <img
            src="/hero-farmer.webp"
            alt="A Sri Lankan flower grower packing fresh roses and gerberas"
            className="max-h-full w-auto max-w-full rounded-3xl object-contain shadow-xl ring-1 ring-border/60"
          />
        </div>
        <ul className="flex flex-wrap gap-2">
          {perks.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-2 rounded-full bg-card py-1.5 pl-1.5 pr-4 text-sm font-semibold text-foreground shadow-sm ring-1 ring-border/60"
            >
              <span className="grid size-7 place-items-center rounded-full bg-brand text-brand-foreground">
                <Icon className="size-4" />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex min-h-dvh flex-col px-5 pb-6 pt-5 sm:px-10 lg:px-12">
        <header className="flex items-center justify-between">
          <img src="/logo.png" alt="FlowerMarket.lk" className="h-10 w-auto lg:invisible" />
          <LanguageSwitch locale={locale} />
        </header>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6">
          <p className="mb-3 text-base font-bold text-brand lg:hidden">{t.auth.heroKicker}</p>
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-bold leading-snug text-foreground sm:text-[1.7rem]">
              {title}
            </h2>
            <p className="mt-1.5 text-base leading-7 text-muted-foreground">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
          <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-sm font-medium text-muted-foreground lg:hidden">
            {perks.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-1.5">
                <Icon className="size-4 text-brand" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-center text-sm text-muted-foreground">
          {t.auth.needHelp}{" "}
          <a
            href="mailto:hi@flowermarket.lk"
            className="font-medium text-brand-ink underline underline-offset-4"
          >
            hi@flowermarket.lk
          </a>
        </p>
      </main>
    </div>
  );
}
