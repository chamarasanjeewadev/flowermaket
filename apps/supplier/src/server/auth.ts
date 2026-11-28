/**
 * Auth server functions for the Supplier Portal.
 */
import { createServerFn } from "@tanstack/react-start";
import { safeRedirectPath } from "@flowers/api/redirect";
import type { SellerType } from "@flowers/api/constants";
import { getCookies, setCookie, getRequestUrl } from "@tanstack/react-start/server";
import { getEnv, tryCreateDb, getInviteByToken } from "@flowers/api";
import { isLocale, type Locale, DEFAULT_LOCALE } from "../i18n";
import { getSupabase, resolveSupplierSession, type SupplierSession } from "./session";

export type { SupplierSession };

/** Normalize a Sri Lankan phone number to E.164 (+94…). */
function toE164(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = `94${d.slice(1)}`;
  if (!d.startsWith("94")) d = `94${d}`;
  return `+${d}`;
}

export interface SignInResult {
  ok: boolean;
  message?: string;
  needsConfirmation?: boolean;
}

/**
 * Origin for OAuth / email-confirmation redirects: always the host the user is
 * actually on (supplier.flowermarket.lk). SITE_URL is only a fallback, because
 * a SITE_URL pointing at the main site would bounce suppliers to flowermarket.lk.
 */
function currentOrigin(): string {
  const requestOrigin = getRequestUrl().origin;
  if (/^https?:\/\//.test(requestOrigin)) return requestOrigin;
  return (getEnv().SITE_URL ?? requestOrigin).replace(/\/$/, "");
}

export const getSupplierSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<SupplierSession> => resolveSupplierSession(),
);

export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    const supabase = getSupabase();
    if (!supabase) {
      return {
        ok: false,
        message:
          'Supabase is not configured — the portal is running in dev mode. Use "Continue to dashboard".',
      };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ ok: boolean }> => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    return { ok: true };
  },
);

/** Self-serve sign-up with email + password. */
export const signUp = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    const supabase = getSupabase();
    if (!supabase) {
      return {
        ok: false,
        message:
          'Supabase is not configured — the portal is running in dev mode. Use "Continue to dashboard".',
      };
    }
    const { data: res, error } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: { emailRedirectTo: `${currentOrigin()}/auth/callback` },
    });
    if (error) return { ok: false, message: error.message };
    // No session means email confirmation is required before they can sign in.
    return { ok: true, needsConfirmation: !res.session };
  });

export interface InviteDetails {
  valid: boolean;
  reason?: "not_found" | "used" | "expired";
  nameEn?: string | null;
  sellerTypes?: SellerType[] | null;
}

/** Validate an invite token and return its pre-fill details (public, pre-auth). */
export const getInvite = createServerFn({ method: "GET" })
  .validator((input: { token: string }) => input)
  .handler(async ({ data }): Promise<InviteDetails> => {
    const db = tryCreateDb();
    if (!db) return { valid: false, reason: "not_found" };
    const invite = await getInviteByToken(db, data.token);
    if (!invite) return { valid: false, reason: "not_found" };
    if (invite.status === "accepted") return { valid: false, reason: "used" };
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      return { valid: false, reason: "expired" };
    }
    return {
      valid: true,
      nameEn: invite.nameEn,
      sellerTypes: invite.sellerTypes,
    };
  });

/** Phase 3 — request an SMS OTP for email-less (handed-over) suppliers. */
export const requestPhoneOtp = createServerFn({ method: "POST" })
  .validator((input: { phone: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    const supabase = getSupabase();
    if (!supabase) {
      return { ok: false, message: "Supabase is not configured." };
    }
    // Normalize to E.164-ish digits (reuse the WhatsApp JID normalizer, strip suffix).
    const phone = toE164(data.phone);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  });

/** Phase 3 — verify the SMS OTP and establish a session. */
export const verifyPhoneOtp = createServerFn({ method: "POST" })
  .validator((input: { phone: string; token: string }) => input)
  .handler(async ({ data }): Promise<SignInResult> => {
    const supabase = getSupabase();
    if (!supabase) {
      return { ok: false, message: "Supabase is not configured." };
    }
    const phone = toE164(data.phone);
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token: data.token,
      type: "sms",
    });
    if (error) return { ok: false, message: error.message };
    return { ok: true };
  });

const NEXT_COOKIE = "auth_next";

/**
 * Build the Google OAuth URL server-side (PKCE verifier lands in a cookie via
 * the adapter); the client then does `window.location.assign(url)`.
 */
export const getGoogleAuthUrl = createServerFn({ method: "POST" })
  .validator((data: { redirect?: string }) => data)
  .handler(
    async ({ data }): Promise<SignInResult & { url?: string }> => {
      const supabase = getSupabase();
      if (!supabase) {
        return {
          ok: false,
          message:
            'Supabase is not configured — the portal is running in dev mode. Use "Continue to dashboard".',
        };
      }

      // Supabase only honours redirectTo when it matches the allow-list entry
      // exactly, and a query string breaks that match (it then falls back to the
      // main-site Site URL). So keep the callback URL bare and carry the
      // post-login path in a short-lived cookie instead.
      const callbackUrl = `${currentOrigin()}/auth/callback`;
      if (data.redirect?.startsWith("/")) {
        setCookie(NEXT_COOKIE, safeRedirectPath(data.redirect), {
          path: "/",
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          maxAge: 600,
        });
      }
      const { data: res, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
          skipBrowserRedirect: true,
        },
      });
      if (error || !res.url) {
        return {
          ok: false,
          message: error?.message ?? "Google sign-in is not available right now.",
        };
      }
      return { ok: true, url: res.url };
    },
  );

/** Exchange the ?code= from the OAuth callback for a session cookie. */
export const exchangeAuthCode = createServerFn({ method: "POST" })
  .validator((data: { code: string }) => data)
  .handler(async ({ data }): Promise<SignInResult & { next?: string }> => {
    const supabase = getSupabase();
    if (!supabase) {
      return { ok: false, message: "Supabase is not configured." };
    }
    const { error } = await supabase.auth.exchangeCodeForSession(data.code);
    if (error) return { ok: false, message: error.message };
    const next = getCookies()[NEXT_COOKIE];
    setCookie(NEXT_COOKIE, "", { path: "/", maxAge: 0 });
    return { ok: true, next: next ? safeRedirectPath(next) : undefined };
  });

// ---------------------------------------------------------------------------
// Locale cookie helpers (cookie-based toggle, no path prefixes)
// ---------------------------------------------------------------------------

const LOCALE_COOKIE = "locale";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export const getLocale = createServerFn({ method: "GET" }).handler(
  async (): Promise<Locale> => {
    const raw = getCookies()[LOCALE_COOKIE];
    return isLocale(raw) ? raw : DEFAULT_LOCALE;
  },
);

export const setLocale = createServerFn({ method: "POST" })
  .validator((locale: unknown): Locale =>
    isLocale(locale) ? locale : DEFAULT_LOCALE,
  )
  .handler(async ({ data }): Promise<Locale> => {
    setCookie(LOCALE_COOKIE, data, {
      path: "/",
      maxAge: ONE_YEAR_SECONDS,
      sameSite: "lax",
    });
    return data;
  });
