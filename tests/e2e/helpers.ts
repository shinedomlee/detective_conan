import { expect, type Page } from "@playwright/test";

export async function advanceDialogue(page: Page): Promise<void> {
  const btn = page.getByTestId("dialogue-next-btn");
  await expect(btn).toHaveAttribute("data-typing", "false");
  await btn.click();
}

export async function ensureParentPinAndOpen(page: Page, pin = "2468"): Promise<void> {
  await page.getByTestId("open-parent-btn").click();
  await expect(page.getByTestId("parent-pin-dialog")).toBeVisible();
  await page.getByTestId("parent-pin-input").fill(pin);
  const confirmInput = page.getByTestId("parent-pin-confirm-input");
  if ((await confirmInput.count()) > 0) {
    await confirmInput.fill(pin);
  }
  await page.getByTestId("pin-submit-btn").click();
  await expect(page.getByTestId("parent-dashboard")).toBeVisible();
}

export async function unlockAllCasesViaParentPin(page: Page, pin = "2468"): Promise<void> {
  await ensureParentPinAndOpen(page, pin);
  await page.getByTestId("parent-tab-settings").click();
  const toggle = page.getByTestId("unlock-all-toggle");
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-pressed")) !== "true") {
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByTestId("parent-close-btn").click();
  await expect(page.getByTestId("welcome-hero")).toBeVisible();
}

async function solveClassifyThree(page: Page): Promise<void> {
  await expect(page.getByTestId("classify-play-board")).toBeVisible();
  const placements: Array<[number, string]> = [
    [0, "saw"],
    [1, "heard"],
    [2, "thinks"],
  ];
  for (const [idx, bin] of placements) {
    await page.getByTestId(`classify-card-${idx}`).click();
    await page.getByTestId(`place-bin-${bin}`).click();
  }
  await page.getByTestId("classify-submit-btn").click();
}

async function solveChoose(page: Page, optionId: string, clueId: string): Promise<void> {
  await expect(page.getByTestId("choose-board")).toBeVisible();
  await page.getByTestId(`choose-option-${optionId}`).click();
  await page.getByTestId(`choose-clue-${clueId}`).click();
  await page.getByTestId("choose-submit").click();
}

export async function completeCheckR1Pre(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Baseline Check (Form A)" })).toBeVisible();

  // Task 1 & Task 2: F1 classify
  await solveClassifyThree(page);
  await solveClassifyThree(page);

  // Task 3 & Task 4: E1 choose
  await solveChoose(page, "r_silver", "ev1");
  await solveChoose(page, "r_brass", "ev1");

  // Task 5: I1 probe (water)
  await expect(page.getByTestId("probe-board")).toBeVisible();
  await page.getByTestId("probe-factor-water-high").click();
  await page.getByTestId("probe-run-btn").click();
  await page.getByTestId("probe-conclusion-c_water").click();
  await page.getByTestId("probe-submit").click();

  // Task 6: I1 probe (ramp)
  await expect(page.getByTestId("probe-board")).toBeVisible();
  await page.getByTestId("probe-factor-ramp-tall").click();
  await page.getByTestId("probe-run-btn").click();
  await page.getByTestId("probe-conclusion-c_ramp").click();
  await page.getByTestId("probe-submit").click();

  // Task 7 & Task 8: C1 choose
  await solveChoose(page, "opt_nina", "w1");
  await solveChoose(page, "opt_cam", "w1");

  // Task 9 & Task 10: D7 choose
  await solveChoose(page, "r_fwd", "d1");
  await solveChoose(page, "r_fwd", "d1");

  // Task 11: I6 meter (likely, possible)
  await expect(page.getByTestId("meter-board")).toBeVisible();
  await page.getByTestId("meter-stop-0-likely").click();
  await page.getByTestId("meter-stop-1-possible").click();
  await page.getByTestId("meter-submit").click();

  // Task 12: I6 meter (likely, impossible)
  await expect(page.getByTestId("meter-board")).toBeVisible();
  await page.getByTestId("meter-stop-0-likely").click();
  await page.getByTestId("meter-stop-1-impossible").click();
  await page.getByTestId("meter-submit").click();

  // Task 13: D4 classify (Watson speech + 2 items: 0 -> safe, 1 -> trap)
  await advanceDialogue(page);
  await expect(page.getByTestId("classify-play-board")).toBeVisible();
  await page.getByTestId("classify-card-0").click();
  await page.getByTestId("place-bin-safe").click();
  await page.getByTestId("classify-card-1").click();
  await page.getByTestId("place-bin-trap").click();
  await page.getByTestId("classify-submit-btn").click();

  // Task 14: D4 classify (Watson speech + 2 items: 0 -> trap, 1 -> safe)
  await advanceDialogue(page);
  await expect(page.getByTestId("classify-play-board")).toBeVisible();
  await page.getByTestId("classify-card-0").click();
  await page.getByTestId("place-bin-trap").click();
  await page.getByTestId("classify-card-1").click();
  await page.getByTestId("place-bin-safe").click();
  await page.getByTestId("classify-submit-btn").click();

  await expect(page.getByRole("heading", { name: "Baseline Check (Form A) — Check-In Complete!" })).toBeVisible();
}
