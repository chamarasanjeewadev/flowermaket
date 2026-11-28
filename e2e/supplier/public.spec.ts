import { expect, test } from "@playwright/test";

// Read-only checks: nothing here creates data.

test("signed-out visitors are sent to login, keeping where they were going", async ({ page }) => {
  await page.goto("/products");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fproducts/);
});

test("login page offers Google, email and a link to register", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await page.getByRole("link", { name: /create|register|sign up/i }).first().click();
  await expect(page).toHaveURL(/\/register/);
});

test("register rejects a short password without calling the server", async ({ page }) => {
  await page.goto("/register", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /at least 8 characters/i })).toBeVisible();
  await expect(page).toHaveURL(/\/register/);
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill("nobody-e2e@flowermarket.lk");
  await page.getByLabel("Password", { exact: true }).fill("definitely-wrong-123");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page.getByRole("alert").filter({ hasText: /invalid/i })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("Google sign-in hands off to Google with our callback", async ({ page }) => {
  await page.goto("/register", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /google/i }).click();
  await page.waitForURL(/accounts\.google\.com/);
  const redirect = decodeURIComponent(page.url());
  expect(redirect).toContain("supabase.co/auth/v1/callback");
});

test("a used or expired email link asks the user to sign in, not an error", async ({ page }) => {
  for (const query of ["error_code=otp_expired&error_description=Email+link+is+invalid", "code=not-a-real-code"]) {
    await page.goto(`/auth/callback?${query}`);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/already used or has expired/i)).toBeVisible();
  }
});
