/**
 * Auth server functions for the Admin Portal.
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookies, getRequestUrl, setCookie } from "@tanstack/react-start/server";
import { safeRedirectPath } from "@flowers/api/redirect";
import { getEnv } from "@flowers/api";
import { getSupabase, resolveAdminSession, type AdminSession } from "./session";

export type { AdminSession };

export interface SignInResult {
  ok: boolean;
  message?: string;
}

/** Origin for OAuth redirects: the host the user is on; SITE_URL is only a fallback. */
function currentOrigin(): string {
  const requestOrigin = getRequestUrl().origin;
  if (/^https?:\/\//.test(requestOrigin)) return requestOrigin;
  return (getEnv().SITE_URL ?? requestOrigin).replace(/\/$/, "");
}

export const getAdminSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminSession> => resolveAdminSession(),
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
