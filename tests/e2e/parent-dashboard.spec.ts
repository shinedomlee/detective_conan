import { expect, test } from "@playwright/test";

test.describe("Multi-Profile Switcher, Parent PIN Gate & Parent Dashboard (EN-14, EN-15, PV-01..PV-06)", () => {
  test("creates Parent PIN, rejects wrong PIN, navigates tabs, switches profiles, and persists break reminder", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await page.getByTestId("open-parent-btn").click();
    await expect(page.getByTestId("parent-pin-dialog")).toBeVisible();

    // First time: create 4-digit PIN (2468)
    await page.getByTestId("parent-pin-input").fill("2468");
    await page.getByTestId("parent-pin-confirm-input").fill("2468");
    await page.getByTestId("pin-submit-btn").click();

    await expect(page.getByTestId("parent-dashboard")).toBeVisible();
    await expect(page.getByTestId("parent-panel-mastery")).toBeVisible();
    await expect(page.getByTestId("parent-panel-mastery")).toContainText("F1 · See vs think");

    // Keyboard ArrowRight across tabs
    await page.getByTestId("parent-tab-mastery").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("parent-panel-traps")).toBeVisible();

    await page.getByTestId("parent-tab-history").click();
    await expect(page.getByTestId("parent-panel-history")).toBeVisible();

    await page.getByTestId("parent-tab-settings").click();
    await expect(page.getByTestId("parent-panel-settings")).toBeVisible();

    // Set session break reminder to 15 min & add a second kid profile
    await page.getByTestId("reminder-select").selectOption("15");
    await page.getByTestId("new-profile-name-input").fill("Maya");
    await page.getByTestId("create-profile-btn").click();

    // Close Parent Dashboard -> Welcome reflects newly active Maya profile
    await page.getByTestId("parent-close-btn").click();
    await expect(page.getByTestId("welcome-hero")).toContainText("Welcome, Detective Maya");
    await expect(page.getByTestId("profile-select")).toBeVisible();

    // Reload: active profile + existing PIN + wrong PIN guard all persist in IndexedDB
    await page.reload();
    await expect(page.getByTestId("welcome-hero")).toContainText("Welcome, Detective Maya");

    await page.getByTestId("open-parent-btn").click();
    await expect(page.getByTestId("parent-pin-confirm-input")).toHaveCount(0);
    await page.getByTestId("parent-pin-input").fill("1111");
    await page.getByTestId("pin-submit-btn").click();
    await expect(page.getByTestId("pin-error-msg")).toContainText("Incorrect 4-digit PIN");

    await page.getByTestId("parent-pin-input").fill("2468");
    await page.getByTestId("pin-submit-btn").click();
    await expect(page.getByTestId("parent-dashboard")).toBeVisible();
    await page.getByTestId("parent-tab-settings").click();
    await expect(page.getByTestId("reminder-select")).toHaveValue("20");
    await page.getByTestId("switch-profile-chris").click();
    await page.getByTestId("parent-close-btn").click();
    await expect(page.getByTestId("welcome-hero")).toContainText("Welcome, Detective Chris");
    await page.getByTestId("open-parent-btn").click();
    await page.getByTestId("parent-pin-input").fill("2468");
    await page.getByTestId("pin-submit-btn").click();
    await page.getByTestId("parent-tab-settings").click();
    await expect(page.getByTestId("reminder-select")).toHaveValue("15");

    // Setting reminder to "0" (Off) persists without Zod/storage warnings
    await page.getByTestId("reminder-select").selectOption("0");
    await page.getByTestId("parent-close-btn").click();
    await page.reload();
    await page.getByTestId("open-parent-btn").click();
    await page.getByTestId("parent-pin-input").fill("2468");
    await page.getByTestId("pin-submit-btn").click();
    await page.getByTestId("parent-tab-settings").click();
    await expect(page.getByTestId("reminder-select")).toHaveValue("0");

    expect(errors).toEqual([]);
  });
});
