import { expect, test, type Page } from "@playwright/test";
import { confirmationLink, createConfirmedUser, deleteE2eAccounts, e2eEmail } from "./db";

/**
 * The path a new grower takes after we send them the portal link.
 * Uses real (throwaway) production accounts; everything is deleted afterwards
 * (E2E_KEEP=1 keeps it for debugging). Shops and products stay drafts, so
 * nothing ever becomes public.
 *
 * Tests that make Supabase send a signup email are opt-in (E2E_SEND_EMAIL=1):
 * the built-in mailer allows ~2 emails/hour for the WHOLE project, so running
 * them can block real suppliers from registering until custom SMTP is set up.
 */
test.describe.configure({ mode: "serial" });

const PASSWORD = "E2e-test-password-42";
const SEND_EMAIL = !!process.env.E2E_SEND_EMAIL;

test.beforeAll(async () => void (await deleteE2eAccounts()));
test.afterAll(async () => void (process.env.E2E_KEEP || (await deleteE2eAccounts())));

async function register(page: Page, email: string) {
  await page.goto("/register", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  // Email confirmation is on in production, so the user must be told to check their inbox.
  await expect(page.getByText(/check your email/i)).toBeVisible();
}

async function signIn(page: Page, email: string) {
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /^sign in$/i }).click();
}

test("confirmed supplier sets up a shop, adds a product and signs back in", async ({ page }, info) => {
  const email = e2eEmail(info.project.name);
  await createConfirmedUser(email, PASSWORD);

  await test.step("first sign-in goes to shop setup", async () => {
    await page.goto("/login", { waitUntil: "networkidle" });
    await signIn(page, email);
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByText(email)).toBeVisible();
  });

  await test.step("create the shop", async () => {
    await page.getByLabel(/shop name \(english\)/i).fill("E2E Test Lotus Farm");
    await page.getByText("Farmer", { exact: true }).click();
    await expect(page.getByRole("checkbox", { name: /farmer/i })).toBeChecked();
    await page.getByLabel(/district/i).selectOption("kandy");
    await page.getByLabel(/^city/i).fill("Peradeniya");
    await page.getByRole("button", { name: "Create shop" }).click();
    await expect(page).not.toHaveURL(/\/onboarding/);
    await expect(page.getByText("E2E Test Lotus Farm").first()).toBeVisible();
  });

  await test.step("add a draft product", async () => {
    await page.goto("/products/new", { waitUntil: "networkidle" });
    await page.getByLabel(/category/i).selectOption({ index: 1 });
    await page.getByLabel(/name \(english\)/i).first().fill("E2E Blue Lotus bunch");
    await page.getByLabel(/price/i).first().fill("1500");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}/);
    await page.goto("/products");
    await expect(page.getByText("E2E Blue Lotus bunch")).toBeVisible();
  });

  await test.step("sign out and sign back in with the password", async () => {
    await page.context().clearCookies({ name: /^sb-/ });
    await page.goto("/products");
    await expect(page).toHaveURL(/\/login/);
    await signIn(page, email);
    await expect(page).toHaveURL(/\/products/);
    await expect(page.getByText("E2E Blue Lotus bunch")).toBeVisible();
  });
});

test.describe("email signup (sends real email)", () => {
  test.skip(!SEND_EMAIL, "set E2E_SEND_EMAIL=1 — uses the project's ~2 emails/hour quota");
  test.skip(({ isMobile }) => isMobile, "desktop only, to spend one email per test");

  test("register tells the user to check their email, and the link signs them in", async ({ page, baseURL }) => {
    const email = e2eEmail("signup");
    await register(page, email);
    const link = await confirmationLink(email, `${baseURL}/auth/callback`);
    if (link) await page.goto(link);
    else await page.goto("/onboarding");
    if (page.url().includes("/login")) await signIn(page, email);
    await expect(page).toHaveURL(/\/onboarding/);
  });

  test("confirmation link opened in another browser (phone mail app) does not error", async ({ browser, baseURL }) => {
    const email = e2eEmail("xdev");
    const signupCtx = await browser.newContext();
    await register(await signupCtx.newPage(), email);
    const link = await confirmationLink(email, `${baseURL}/auth/callback`);
    await signupCtx.close();
    test.skip(!link, "Mail scanner consumed the link before we could open it");

    // Fresh browser: no PKCE verifier cookie from the signup request.
    const mailCtx = await browser.newContext({ storageState: test.info().project.use.storageState });
    const mail = await mailCtx.newPage();
    await mail.goto(link!);
    await expect(mail).toHaveURL(/\/(onboarding|login)/);
    if (mail.url().includes("/login")) {
      // Supabase confirmed the address; with no verifier here we expect the friendly
      // "sign in" notice, never a raw error, and the password then works.
      await expect(mail.getByRole("alert")).toHaveText(/already used or has expired/i);
      await signIn(mail, email);
    }
    await expect(mail).toHaveURL(/\/onboarding/);
    await mailCtx.close();
  });
});
