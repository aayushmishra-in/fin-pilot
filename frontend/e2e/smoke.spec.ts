import { expect, test, type Page } from "@playwright/test";

type Membership = {
  company_id: string;
  name: string;
  currency_code: string;
  created_at: string;
  role: "owner" | "accountant" | "viewer";
  permissions: string[];
};

const ownerPermissions = [
  "dashboard:read", "transactions:read", "invoices:read", "digests:read", "anomalies:read",
  "chat:ask", "invoice:upload", "invoice:review", "invoices:manage", "transaction:categorize",
  "transaction:manage", "categories:manage", "budgets:manage", "company:edit", "members:manage",
  "company:currency", "company:delete", "owner:grant",
];
const viewerPermissions = ["dashboard:read", "transactions:read", "invoices:read", "digests:read", "anomalies:read", "chat:ask"];

function membership(companyId: string, name: string, role: Membership["role"]): Membership {
  return {
    company_id: companyId,
    name,
    currency_code: "USD",
    created_at: "2026-10-01T12:00:00Z",
    role,
    permissions: role === "owner" ? ownerPermissions : viewerPermissions,
  };
}

async function signInWithMockedApi(page: Page, companies: Membership[], email: string) {
  const user = {
    id: "supabase-e2e-user",
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { full_name: "E2E User", email_verified: true },
    created_at: "2026-10-01T12:00:00Z",
  };

  await page.route("**/auth/v1/token*", (route) => route.fulfill({
    json: {
      access_token: "e2e-auth-token", token_type: "bearer", expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "e2e-refresh-token", user,
    },
  }));
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith("/auth/me")) {
      await route.fulfill({ json: { id: "user-e2e", email, full_name: "E2E User", avatar_url: null, created_at: user.created_at } });
    } else if (path.endsWith("/companies")) {
      await route.fulfill({ json: companies });
    } else if (path.endsWith("/categories")) {
      await route.fulfill({ json: [] });
    } else if (path.endsWith("/transactions")) {
      const companyId = path.split("/").at(-2) ?? "";
      const description = companyId === "company-a" ? "Private company A entry" : "Company B entry";
      const item = companyId === "company-a" ? {
        id: "transaction-a", company_id: companyId, date: "2026-11-11", amount: "-76.25",
        description, category_id: null, source: "manual", categorization_status: "done",
      } : {
        id: "transaction-b", company_id: companyId, date: "2026-11-11", amount: "19.50",
        description, category_id: null, source: "manual", categorization_status: "done",
      };
      await route.fulfill({ json: { items: [item], total: 1, offset: 0, limit: 50, has_more: false } });
    } else {
      await route.fulfill({ status: 204, body: "" });
    }
  });

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("e2e-password");
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("switches between company-scoped transaction lists", async ({ page }) => {
  const companies = [
    membership("company-a", "Private Studio", "owner"),
    membership("company-b", "Shared Studio", "owner"),
  ];
  await signInWithMockedApi(page, companies, "owner@example.com");
  await expect(page).toHaveURL(/\/companies$/);

  await page.getByRole("link").filter({ hasText: "Private Studio" }).click();
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByText("Private company A entry")).toBeVisible();

  await page.getByLabel("Switch company").selectOption("company-b");
  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByText("Company B entry")).toBeVisible();
  await expect(page.getByText("Private company A entry")).toHaveCount(0);
});

test("keeps a viewer read-only and blocks an unrelated company URL", async ({ page }) => {
  await signInWithMockedApi(page, [membership("company-b", "Shared Studio", "viewer")], "viewer@example.com");
  await page.goto("/c/company-a/transactions");
  await expect(page).toHaveURL(/\/companies$/);

  await page.goto("/c/company-b/transactions");
  await expect(page.getByText("Company B entry")).toBeVisible();
  await expect(page.getByRole("button", { name: "New transaction" })).toHaveCount(0);
  await expect(page.getByLabel("Switch company").locator("option")).toHaveCount(1);
});

test("scrolls the workspace sidebar to the access details in a short window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 560 });
  await signInWithMockedApi(page, [membership("company-a", "Private Studio", "owner")], "owner@example.com");
  await expect(page).toHaveURL(/\/c\/company-a\/dashboard$/);
  await page.goto("/c/company-a/transactions");
  await expect(page.getByText("Private company A entry")).toBeVisible();

  const sidebar = page.getByRole("complementary", { name: "Workspace sidebar" });
  const access = sidebar.getByText("Your access", { exact: true }).locator("..");
  const main = page.getByRole("main");
  const mainTop = (await main.boundingBox())?.y;
  await expect(access).not.toBeInViewport();
  await sidebar.hover();
  await page.mouse.wheel(0, 900);
  await expect(access).toBeInViewport({ ratio: 1 });
  expect((await main.boundingBox())?.y).toBe(mainTop);

  await page.mouse.wheel(0, -900);
  await expect(access).not.toBeInViewport();
  await sidebar.focus();
  await expect(sidebar).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect(access).toBeInViewport({ ratio: 1 });
});

test.describe("phone workspace navigation", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 680 } });

  test("opens with a tap and reaches the last owner link", async ({ page }) => {
    await signInWithMockedApi(page, [membership("company-a", "Private Studio", "owner")], "owner@example.com");
    const menu = page.getByRole("button", { name: "Workspace menu" });
    const navigation = page.getByRole("navigation", { name: "Company navigation" });
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(navigation).toBeHidden();

    await menu.tap();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(navigation.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    const members = navigation.getByRole("link", { name: "Members" });
    await members.scrollIntoViewIfNeeded();
    await expect(members).toBeInViewport({ ratio: 1 });

    await navigation.getByRole("link", { name: "Transactions" }).tap();
    await expect(page.getByText("Private company A entry")).toBeVisible();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(navigation).toBeHidden();
  });
});

test("uses tablet navigation by keyboard and respects viewer permissions", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 820 });
  await signInWithMockedApi(page, [membership("company-b", "Shared Studio", "viewer")], "viewer@example.com");
  const menu = page.getByRole("button", { name: "Workspace menu" });
  const navigation = page.getByRole("navigation", { name: "Company navigation" });
  await expect(menu).toBeVisible();
  await menu.press("Enter");
  await expect(navigation.getByRole("link", { name: "Budgets" })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Members" })).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(navigation.getByRole("link", { name: "Overview" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(menu).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(navigation.getByRole("link", { name: "Transactions" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Company B entry")).toBeVisible();
  await expect(navigation).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(page.getByRole("button", { name: "New transaction" })).toHaveCount(0);
});
