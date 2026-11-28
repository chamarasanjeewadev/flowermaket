import { createFileRoute, redirect } from "@tanstack/react-router";
import { safeRedirectPath } from "@flowers/api/redirect";
import { exchangeAuthCode } from "../server/auth";

/**
 * OAuth landing pad: exchanges ?code= for a session cookie server-side, then
 * bounces to the intended destination. New suppliers land on "/", and the
 * root beforeLoad forwards them to /onboarding when they have no shop yet.
 * Errors bounce to /login where the `error` search param is shown.
 */
export const Route = createFileRoute("/auth/callback")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { code?: string; redirect?: string; error_code?: string; error_description?: string } => ({
    code: typeof search.code === "string" ? search.code : undefined,
    redirect:
      typeof search.redirect === "string" ? search.redirect : undefined,
    error_code: typeof search.error_code === "string" ? search.error_code : undefined,
    error_description:
      typeof search.error_description === "string"
        ? search.error_description
        : undefined,
  }),
  beforeLoad: async ({ search }) => {
    // Email link already used (e.g. by a mail scanner) or expired: the address is
    // usually confirmed already, so ask them to sign in rather than show an error.
    if (search.error_code === "otp_expired") {
      throw redirect({ to: "/login", search: { notice: "email_link" } });
    }
    if (!search.code) {
      throw redirect({
        to: "/login",
        search: {
          error:
            search.error_description ??
            "Sign-in was cancelled or the provider is not enabled.",
        },
      });
    }
    const result = await exchangeAuthCode({ data: { code: search.code } });
    // Email confirmation opened in another browser/device: Supabase has
    // confirmed the address, but there is no PKCE verifier here to sign in.
    if (!result.ok && /verifier|flow state/i.test(result.message ?? "")) {
      throw redirect({ to: "/login", search: { notice: "email_link" } });
    }
    if (!result.ok) {
      throw redirect({
        to: "/login",
        search: { error: result.message ?? "Sign-in failed." },
      });
    }
    throw redirect({ href: result.next ?? safeRedirectPath(search.redirect) });
  },
  component: AuthCallbackPending,
});

function AuthCallbackPending() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center text-sm text-muted-foreground">
      Completing sign-in…
    </div>
  );
}
