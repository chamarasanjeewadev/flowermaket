import * as React from "react";
import {
  Link,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, buttonVariants } from "@flowers/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flowers/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@flowers/ui/components/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@flowers/ui/components/sheet";
import { cn } from "@flowers/ui/lib/utils";
import { Check, Globe, Menu, Search, ShoppingBag } from "lucide-react";
import { LOCALES, type Locale } from "../i18n";
import { useT } from "../i18n/react";
import { signOut } from "../server/auth";
import { setLocale } from "../server/locale";
import { refreshSession, type SessionUser } from "../lib/session";
import { CONTACT_WHATSAPP_URL } from "../lib/site";
import { track } from "../lib/analytics";
import { WhatsAppGlyph } from "./WhatsAppGlyph";
import { useEnquiry } from "../lib/enquiry";

const LANGUAGES: ReadonlyArray<{
  code: Locale;
  label: string;
  short: string;
}> = [
  { code: "en", label: "English", short: "EN" },
  { code: "si", label: "සිංහල", short: "සිං" },
];

/**
 * Locale switcher: rewrites the current path's locale prefix + sets cookie.
 * E.g. /si/login → /en/login when switching to English.
 */
function LanguageSwitcher() {
  const router = useRouter();
  const { t, locale } = useT();
  const routerState = useRouterState();
  const [busy, setBusy] = React.useState(false);
  const current = LANGUAGES.find((l) => l.code === locale) ?? LANGUAGES[0]!;

  async function select(code: Locale) {
    if (code === locale || busy) return;
    setBusy(true);
    try {
      await setLocale({ data: code });
      // Rewrite path: replace the locale segment at position 1
      const pathname = routerState.location.pathname;
      // pathname is like /en/login or /si/
      const segments = pathname.split("/"); // ["", "en", "login"]
      // Confirm segment[1] is one of our locales before replacing
      if (segments[1] !== undefined && (LOCALES as readonly string[]).includes(segments[1])) {
        segments[1] = code;
      } else {
        segments.splice(1, 0, code);
      }
      const newPath = segments.join("/") || "/";
      router.history.push(newPath);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={t.nav.changeLanguage}>
          <Globe className="size-4" aria-hidden="true" />
          <span className="text-xs font-semibold">{current.short}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {LANGUAGES.map((l) => (
          <DropdownMenuItem
            key={l.code}
            lang={l.code}
            onSelect={() => void select(l.code)}
            className="flex items-center justify-between"
          >
            {l.label}
            {l.code === locale && (
              <Check className="size-4 text-primary" aria-hidden="true" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Wordmark({ ariaLabel }: { ariaLabel: string }) {
  const { locale } = useT();
  return (
    <Link
      to="/$locale"
      params={{ locale }}
      className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={ariaLabel}
    >
      <img src="/logo.png" alt={ariaLabel} className="h-7 w-auto sm:h-8" />
    </Link>
  );
}

/** "Sign in" affordance while Supabase is not configured yet. */
function AuthDisabledSignIn({ className }: { className?: string }) {
  const { t } = useT();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className={cn("text-muted-foreground", className)}
        onClick={() => setOpen(true)}
      >
        {t.nav.login}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.auth.soonTitle}</DialogTitle>
            <DialogDescription>{t.auth.soonBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>{t.common.gotIt}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function UserMenu({
  session,
}: {
  session: Extract<SessionUser, { kind: "authenticated" }>;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useT();
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await signOut();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      await refreshSession(queryClient, router);
      router.history.push(`/${locale}/`);
      toast.success(t.nav.signedOutToast);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={t.nav.accountMenu}>
          {session.fullName ?? session.email}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem asChild>
          <Link to="/$locale" params={{ locale }}>
            {t.nav.myAccount}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/$locale/design" params={{ locale }}>
            {t.nav.design}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void handleSignOut()}
          disabled={signingOut}
        >
          {t.nav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Thin top progress bar while a route loader is in flight, so slow
 * navigations (e.g. opening a shop) give immediate feedback. */
function NavigationProgress() {
  const pending = useRouterState({
    select: (s) => s.status === "pending",
  });
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    if (!pending) {
      setVisible(false);
      return;
    }
    // Skip the bar for near-instant navigations.
    const id = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(id);
  }, [pending]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden transition-opacity duration-300",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="h-full w-1/3 animate-[nav-progress_1.1s_ease-in-out_infinite] bg-brand" />
    </div>
  );
}

/** Full-width search bar shown under the top bar on mobile — the primary
 * way into the catalog on small screens. Submits to /products?q=. */
function MobileSearch() {
  const { t, locale } = useT();
  const navigate = useNavigate();
  const currentQ = useRouterState({
    select: (s) => {
      const q = (s.location.search as Record<string, unknown>).q;
      return typeof q === "string" ? q : "";
    },
  });
  const [q, setQ] = React.useState(currentQ);
  React.useEffect(() => setQ(currentQ), [currentQ]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    void navigate({
      to: "/$locale/products",
      params: { locale },
      search: term ? { q: term } : {},
    });
    (document.activeElement as HTMLElement | null)?.blur();
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className="mx-auto max-w-6xl px-4 pb-3 md:hidden"
    >
      <div className="flex h-10 items-center overflow-hidden rounded-xl bg-foreground/[0.06] transition-shadow focus-within:bg-card focus-within:ring-4 focus-within:ring-ring/15">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t.catalog.searchPlaceholder}
          aria-label={t.nav.search}
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent pl-3.5 text-[16px] text-foreground placeholder:text-muted-foreground focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="submit"
          aria-label={t.nav.search}
          className="mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground"
        >
          <Search className="size-[18px]" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

export function Header({ session }: { session: SessionUser }) {
  const { t, locale } = useT();
  const { count, hydrated } = useEnquiry();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navLink =
    "whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium tracking-[-0.01em] text-foreground/65 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&.active]:text-foreground";

  return (
    <header className="glass sticky top-0 z-40 border-b border-foreground/[0.06]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:h-16 sm:gap-3">
        <Wordmark ariaLabel={t.nav.homeAria} />

        <nav
          aria-label={t.nav.siteNavigation}
          className="mx-auto hidden items-center gap-1 lg:flex"
        >
          <Link to="/$locale/products" params={{ locale }} className={navLink}>
            {t.nav.browse}
          </Link>
          <Link
            to="/$locale/shops"
            params={{ locale }}
            search={{}}
            className={navLink}
          >
            {t.nav.shops}
          </Link>
          <Link
            to="/$locale/fresh-flowers-near-me"
            params={{ locale }}
            className={navLink}
          >
            {t.nav.nearMe}
          </Link>
          <Link
            to="/$locale/products"
            params={{ locale }}
            search={{ type: "wholesale" }}
            className={navLink}
          >
            {t.nav.wholesale}
          </Link>
          <Link
            to="/$locale/fresh-flower-quotation-generator"
            params={{ locale }}
            search={{ q: undefined }}
            className={`${navLink} hidden lg:inline-flex`}
          >
            {t.nav.quotation}
          </Link>
          <Link to="/$locale/design" params={{ locale }} className={navLink}>
            {t.nav.design}
          </Link>
          <Link to="/$locale/blog" params={{ locale }} className={navLink}>
            {t.nav.guides}
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5 lg:ml-0">
          <Link
            to="/$locale/products"
            params={{ locale }}
            aria-label={t.nav.browse}
            className="hidden size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
          >
            <Search className="size-[18px]" aria-hidden="true" />
          </Link>
          <a
            href={CONTACT_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track.whatsappLead("header")}
            aria-label={t.nav.whatsapp}
            className="inline-flex size-10 items-center justify-center rounded-full text-whatsapp transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <WhatsAppGlyph className="size-[19px]" />
          </a>
          <LanguageSwitcher />
          {session.kind === "authenticated" ? (
            <UserMenu session={session} />
          ) : session.kind === "auth_disabled" ? (
            <AuthDisabledSignIn className="hidden sm:inline-flex" />
          ) : (
            <Link
              to="/$locale/login"
              params={{ locale }}
              className={cn(
                buttonVariants({ size: "sm" }),
                "hidden sm:inline-flex",
              )}
            >
              {t.nav.login}
            </Link>
          )}

          <Link
            to="/$locale/enquiry"
            params={{ locale }}
            aria-label={t.nav.enquiry}
            className="relative inline-flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <ShoppingBag className="size-[18px]" aria-hidden="true" />
            {hydrated && count > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold tabular-nums text-brand-foreground ring-2 ring-background">
                {count}
              </span>
            )}
          </Link>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={t.nav.openMenu}
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="text-left">
                <img src="/logo.png" alt="FlowerMarket.lk" className="h-8 w-auto" />
              </SheetTitle>
              <SheetDescription className="sr-only">
                {t.nav.siteNavigation}
              </SheetDescription>
              <nav aria-label="Mobile" className="mt-6 flex flex-col">
                <Link
                  to="/$locale/products"
                  params={{ locale }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.browse}
                </Link>
                <Link
                  to="/$locale/shops"
                  params={{ locale }}
                  search={{}}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.shops}
                </Link>
                <Link
                  to="/$locale/fresh-flowers-near-me"
                  params={{ locale }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.nearMe}
                </Link>
                <Link
                  to="/$locale/products"
                  params={{ locale }}
                  search={{ type: "wholesale" }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.wholesale}
                </Link>
                <Link
                  to="/$locale/fresh-flower-quotation-generator"
                  params={{ locale }}
                  search={{ q: undefined }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.quotation}
                </Link>
                <Link
                  to="/$locale/design"
                  params={{ locale }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.design}
                </Link>
                <Link
                  to="/$locale/blog"
                  params={{ locale }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 border-b border-border/70 px-1 py-3.5 text-[17px] font-medium tracking-[-0.015em] text-foreground transition-colors hover:text-brand-ink"
                >
                  {t.nav.guides}
                </Link>
              </nav>
              <div className="mt-6 space-y-2">
                <a
                  href={CONTACT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    track.whatsappLead("header");
                    setMobileOpen(false);
                  }}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "w-full gap-2",
                  )}
                >
                  <WhatsAppGlyph className="size-4 text-whatsapp" />
                  {t.nav.whatsapp}
                </a>
                {session.kind === "anonymous" && (
                  <Link
                    to="/$locale/login"
                    params={{ locale }}
                    onClick={() => setMobileOpen(false)}
                    className={cn(buttonVariants(), "w-full")}
                  >
                    {t.nav.login}
                  </Link>
                )}
                {session.kind === "auth_disabled" && (
                  <AuthDisabledSignIn className="w-full" />
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <MobileSearch />
      <NavigationProgress />
    </header>
  );
}
