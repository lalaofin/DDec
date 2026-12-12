import { expect, test, type Page } from "@playwright/test";

async function startDemo(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/onboarding/);
  await expect(page.getByText(/No alert does not mean no danger/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "What we ask for and why" })).toBeVisible();
  await page.getByRole("button", { name: "Try demo mode" }).click();
  await expect(page).toHaveURL("/");
}

test("demo mode: alerts are clearly fictional and show status, source and times", async ({ page }) => {
  await startDemo(page);
  await expect(page.getByText(/DEMO MODE – all alerts, reports and figures shown are fictional/)).toBeVisible();
  await expect(page.getByText(/Data status: Up to date/)).toBeVisible();
  const cards = page.getByRole("article");
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const card = cards.nth(i);
    await expect(card.getByText("Demonstration data (fictional)")).toBeVisible();
    await expect(card.getByText("Last update")).toBeVisible();
    await expect(card.getByText("Source", { exact: true })).toBeVisible();
  }
  await expect(page.getByText(/Data status: Up to date/)).toBeVisible();
});

test("map: approximate areas only, with notice, filters and an accessible table", async ({ page, context }) => {
  await startDemo(page);
  await page.getByRole("link", { name: "Map" }).click();
  await expect(page.getByText(/never shows people or movement/)).toBeVisible();
  await expect(page.getByRole("group", { name: "Time period" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("checkbox", { name: /Unconfirmed – under review/ }).uncheck();
  await expect(page.getByRole("table")).toBeVisible();
  // the map never asked for location
  const perms = await page.evaluate(async () => (await navigator.permissions.query({ name: "geolocation" })).state);
  expect(perms).not.toBe("granted");
  void context;
});

test("reporting: private, unconfirmed, deletable", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("link", { name: "Report" }).click();
  await expect(page.getByText(/A report is not a confirmation/)).toBeVisible();
  await page.getByRole("link", { name: /Sign in or create an account/ }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@example.org`);
  await page.getByLabel(/Password/).fill("a long enough password");
  await page.getByRole("button", { name: "Create an account" }).first().click();
  await expect(page).toHaveURL("/");

  await page.getByRole("link", { name: "Report" }).click();
  // submitting without required fields shows accessible errors
  await page.getByRole("button", { name: "Send private report" }).click();
  await expect(page.getByText("Choose what you observed.")).toBeVisible();

  await page.getByRole("radio", { name: "Aerial object heard" }).check();
  await page.getByLabel(/Which broad area/).selectOption({ label: "Riverside" });
  await page.getByLabel(/Short description/).fill("at 50.4501, 30.5234");
  await page.getByRole("checkbox", { name: /my report is not a confirmation/ }).check();
  await page.getByRole("button", { name: "Send private report" }).click();
  await expect(page.getByText(/don't include coordinates/)).toBeVisible();

  await page.getByLabel(/Short description/).fill("Buzzing sound for a minute");
  await page.getByRole("button", { name: "Send private report" }).click();
  await expect(page.getByText(/sent privately and is under review/)).toBeVisible();
  await expect(page.getByText("Under review – not a confirmation")).toBeVisible();

  await page.getByRole("button", { name: "Delete this report" }).click();
  await expect(page.getByText("You have not sent any reports.")).toBeVisible();
});

test("settings: notification categories are independent and persist", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("link", { name: "Settings" }).click();
  const guidance = page.getByRole("checkbox", { name: /Important safety guidance/ });
  const official = page.getByRole("checkbox", { name: /Official alerts/ });
  await expect(guidance).not.toBeChecked();
  await guidance.check();
  await official.uncheck();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Important safety guidance/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Official alerts/ })).not.toBeChecked();
  await expect(page.getByText(/Reports are deleted after 180 days/)).toBeVisible();
});

test("guidance and history show sources, dates and demo labels", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("link", { name: "Guidance" }).click();
  await expect(page.getByText(/never approach, touch, pick up or try to disable/)).toBeVisible();
  await expect(page.getByText(/Not yet validated by a competent organisation/).first()).toBeVisible();
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText(/synthetic demonstration figures/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "How these figures are calculated" })).toBeVisible();
});

test("keyboard: skip link and navigation work without a mouse", async ({ page }) => {
  await startDemo(page);
  await page.goto("/map");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  // after client-side navigation, focus moves to the main content for screen-reader users
  await page.getByRole("link", { name: "Guidance" }).press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.goto("/settings");
  await page.getByLabel("Country or region").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Language", { exact: true })).toBeFocused();
});

test("without a configured source and no demo region, live alerts are reported unavailable", async ({ page }) => {
  await page.goto("/onboarding");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Live alerts unavailable/).first()).toBeVisible();
  await expect(page.getByText(/If an air threat alert is issued/)).toBeVisible();
});
