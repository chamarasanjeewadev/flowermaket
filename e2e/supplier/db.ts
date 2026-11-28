/**
 * Direct-DB helpers for the supplier journey test: confirm the test user's email
 * (we can't read the inbox) and delete everything the test created.
 * Only ever touches accounts whose email matches E2E_EMAIL_PATTERN. Public tables go
 * through Drizzle; raw SQL is used only for Supabase-owned auth.* tables, which
 * are not in the Drizzle schema.
 */
import postgres from "postgres";
import { eq, inArray, sql as dsql } from "drizzle-orm";
import { createDb, products, shops, users } from "@flowers/db";

// Locally the DB URL comes from the root .env; in CI pass it as an env var instead.
try {
  process.loadEnvFile(new URL("../../.env", import.meta.url));
} catch {
  /* no .env file — rely on the process environment */
}

export const E2E_EMAIL_PATTERN = "flowermarketplacesl+e2e-%@gmail.com";

export function e2eEmail(tag: string): string {
  return `flowermarketplacesl+e2e-${tag}-${Date.now()}@gmail.com`;
}

function connect() {
  const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DIRECT_DATABASE_URL missing from root .env");
  return postgres(url, { max: 1, prepare: false });
}

/**
 * Signup verify link, as it would appear in the confirmation email.
 * Null when the email is already confirmed: Gmail's link scanner can open the
 * link within seconds of sending, which consumes the one-time token.
 */
export async function confirmationLink(email: string, redirectTo: string): Promise<string | null> {
  const sql = connect();
  try {
    const [row] = await sql<{ confirmation_token: string; email_confirmed_at: Date | null }[]>`
      select confirmation_token, email_confirmed_at from auth.users where email = ${email}`;
    if (!row) throw new Error(`signup did not create a user for ${email}`);
    if (row.email_confirmed_at || !row.confirmation_token) return null;
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const q = new URLSearchParams({ token: row.confirmation_token, type: "signup", redirect_to: redirectTo });
    return `${supabaseUrl}/auth/v1/verify?${q}`;
  } finally {
    await sql.end();
  }
}

/**
 * Create an already-confirmed email/password user without sending any email
 * (Supabase's built-in mailer allows ~2 emails/hour for the whole project).
 * The handle_new_user trigger adds the public.users row.
 */
export async function createConfirmedUser(email: string, password: string): Promise<void> {
  const sql = connect();
  try {
    await sql.begin(async (tx) => {
      const [u] = await tx<{ id: string }[]>`
        insert into auth.users (instance_id, id, aud, role, email, encrypted_password,
          email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change_token_new, email_change)
        values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated',
          'authenticated', ${email}, extensions.crypt(${password}, extensions.gen_salt('bf')),
          now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
        returning id`;
      await tx`
        insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        values (${u!.id}, ${u!.id}, ${tx.json({ sub: u!.id, email, email_verified: true })}, 'email', now(), now(), now())`;
    });
  } finally {
    await sql.end();
  }
}

/**
 * Delete every e2e account and its shops/products. Safe to run repeatedly.
 * Each account is deleted in its own transaction, so one account that can't be
 * removed (e.g. an admin linked an order or RFQ to its shop) doesn't block the
 * rest; those are reported by email so they can be cleaned up by hand.
 */
export async function deleteE2eAccounts(): Promise<number> {
  const url = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DIRECT_DATABASE_URL missing from root .env");
  const db = createDb(url);
  try {
    // auth.users is Supabase-owned and not in the Drizzle schema, so these two
    // statements are the only raw SQL here.
    const accounts = await db.execute<{ id: string; email: string }>(
      dsql`select id, email from auth.users where email like ${E2E_EMAIL_PATTERN}`,
    );
    const failed: string[] = [];
    for (const { id, email } of accounts) {
      try {
        await db.transaction(async (tx) => {
          const owned = tx.select({ id: shops.id }).from(shops).where(eq(shops.ownerUserId, id));
          await tx.delete(products).where(inArray(products.shopId, owned));
          await tx.delete(shops).where(eq(shops.ownerUserId, id));
          await tx.delete(users).where(eq(users.id, id));
          await tx.execute(dsql`delete from auth.users where id = ${id}`);
        });
      } catch (err) {
        failed.push(`${email} (${err instanceof Error ? err.message : String(err)})`);
      }
    }
    if (failed.length) throw new Error(`Could not delete e2e accounts:\n${failed.join("\n")}`);
    return accounts.length;
  } finally {
    await db.$client.end();
  }
}
