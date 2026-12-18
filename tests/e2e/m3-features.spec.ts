import { expect, test } from "@playwright/test";
import { advanceDialogue, unlockAllCasesViaParentPin } from "./helpers";

test.describe("M3 Multi-Pack Switcher, Side Practice, Watson Co-Play, Reasoning Autopsy & Offline PWA", () => {
  test("switches cleanly across CB1, CB2, CB3, SIDE-R1, and CHECK-R1 casebooks on Welcome", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await expect(page.getByTestId("pack-switcher")).toBeVisible();
    await expect(page.getByTestId("welcome-hero")).toContainText("CB1");

    await page.getByTestId("pack-tab-CB2").click();
    await expect(page.getByTestId("welcome-hero")).toContainText("Casebook 2 — Maple Primary School");
    await expect(page.getByTestId("case-card-CB2-01")).toBeVisible();
    await expect(page.getByTestId("case-card-CB2-01")).toContainText("Case 9");

    await page.getByTestId("pack-tab-CB3").click();
    await expect(page.getByTestId("welcome-hero")).toContainText("Casebook 3 — Home Kitchen");
    await expect(page.getByTestId("case-card-CB3-05")).toBeVisible();

    await page.getByTestId("pack-tab-SIDE-R1").click();
    await expect(page.getByTestId("case-card-SIDE-F1-SCHOOL")).toBeVisible();

    await page.getByTestId("pack-tab-CHECK-R1").click();
    await expect(page.getByTestId("welcome-hero")).toContainText("Before & After Reasoning Check");
    await expect(page.getByTestId("case-card-CHECK-R1-PRE")).toBeVisible();
    await expect(page.getByTestId("case-card-CHECK-R1-POST")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("completes CB2-01 with Watson Co-Play cue+rating, Autopsy replay, Calibration, PV-04 history, PV-05 weekly carry, and Side Practice launch", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await unlockAllCasesViaParentPin(page, "2468");
    const coPlayToggle = page.getByTestId("coplay-session-toggle");
    await expect(coPlayToggle).toHaveAttribute("aria-pressed", "false");
    await coPlayToggle.click();
    await expect(coPlayToggle).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("pack-tab-CB2").click();
    await page.getByTestId("play-case-CB2-01").click();
    await expect(page.getByTestId("stage-panel")).toBeVisible();

    // Hook dialogue (3 lines)
    await advanceDialogue(page);
    await advanceDialogue(page);
    await advanceDialogue(page);

    // Model demo for link@1 + follow-up dialogue
    await expect(page.getByTestId("link-demo-board")).toBeVisible();
    await page.getByRole("button", { name: "Got it — my turn" }).click();
    await advanceDialogue(page);

    // Interact 1: choose@1 (volcano-rule) — Watson Co-Play shows cue on play step & clues are numbered cleanly
    await expect(page.getByTestId("choose-board")).toBeVisible();
    await expect(page.getByTestId("watson-coplay-cue")).toBeVisible();
    await expect(page.getByTestId("choose-clue-K1")).toContainText(/Clue \d+:/);
    // Deliberately submit wrong rule once to trigger E1-T1 for Side Practice recommendation
    await page.getByTestId("choose-option-rule_ribbon").click();
    await page.getByTestId("choose-clue-K1").click();
    await page.getByTestId("choose-submit").click();
    await advanceDialogue(page);
    await page.getByTestId("choose-option-rule_mix").click();
    await page.getByTestId("choose-clue-K1").click();
    await page.getByTestId("choose-submit").click();
    await advanceDialogue(page);

    // Interact 2: link@1 (cause-links; soda->foam locked by demo, connect cart->spill)
    await expect(page.getByTestId("link-board")).toBeVisible();
    await page.getByTestId("link-node-cart").click();
    await page.getByTestId("link-node-spill").click();
    await page.getByTestId("link-submit").click();
    await advanceDialogue(page);

    // Accuse + Watson Co-Play rating mode
    await expect(page.getByTestId("watson-coplay-card")).toBeVisible();
    await page.getByTestId("watson-rate-clear").click();
    await expect(page.getByTestId("watson-rate-clear")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("accuse-answer-sam").click();
    await page.getByTestId("accuse-clue-K1").click();
    await page.getByTestId("accuse-clue-K2").click();
    await page.getByTestId("accuse-conf-sure").click();
    await page.getByTestId("accuse-submit-btn").click();

    // Sam celebration -> @card E1 ("Next Casebook Card") -> @card E2 ("Continue to Take-Home Tip") -> @carry -> End
    await advanceDialogue(page);
    await expect(page.getByTestId("wrap-continue-btn")).toHaveText("Next Casebook Card");
    await page.getByTestId("wrap-continue-btn").click();
    await expect(page.getByTestId("wrap-continue-btn")).toHaveText("Continue to Take-Home Tip");
    await page.getByTestId("wrap-continue-btn").click();
    await page.getByTestId("wrap-continue-btn").click();

    await expect(page.getByRole("heading", { name: "The Foaming Volcano Tray — Case Solved!" })).toBeVisible();
    await expect(page.getByTestId("kid-autopsy-recap")).toBeVisible();

    // Open Reasoning Autopsy tab
    await page.getByTestId("wrap-autopsy-btn").click();
    await expect(page.getByTestId("autopsy-panel")).toBeVisible();
    await expect(page.getByTestId("autopsy-clue-audit")).toBeVisible();
    await expect(page.getByTestId("autopsy-steps")).toBeVisible();
    await expect(page.getByTestId("autopsy-step-volcano-rule")).toBeVisible();
    await expect(page.getByTestId("autopsy-step-cause-links")).toBeVisible();
    await expect(page.getByTestId("autopsy-step-accuse_culprit")).toContainText("clear");

    // Open Parent Peek (PIN-gated) -> Full Parent Dashboard -> Calibration, History columns (PV-04), Weekly Carry (PV-05), and Side Practice launch
    await page.getByTestId("wrap-parent-btn").click();
    await expect(page.getByTestId("parent-pin-dialog")).toBeVisible();
    await page.getByTestId("parent-pin-input").fill("2468");
    await page.getByTestId("pin-submit-btn").click();
    await expect(page.getByTestId("parent-peek-panel")).toBeVisible();
    await page.getByTestId("wrap-open-parent-dashboard-btn").click();
    await expect(page.getByTestId("parent-dashboard")).toBeVisible();

    await page.getByTestId("parent-tab-check").click();
    await expect(page.getByTestId("calibration-panel")).toContainText("Calibration score: 95%");

    await page.getByTestId("parent-tab-history").click();
    const historyTable = page.getByTestId("parent-panel-history").locator("table");
    await expect(historyTable.locator("thead")).toContainText("Date");
    await expect(historyTable.locator("thead")).toContainText("Proof");
    await expect(historyTable.locator("thead")).toContainText("Time");
    await expect(page.getByTestId("carry-show-all-toggle")).toBeVisible();

    await page.getByTestId("parent-tab-traps").click();
    await expect(page.getByTestId("launch-side-E1")).toBeEnabled();
    await page.getByTestId("launch-side-E1").click();
    await expect(page.getByTestId("stage-panel")).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("reloads Welcome and opens an unlocked check case completely offline via PWA Service Worker precache", async ({
    page,
    context,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("welcome-hero")).toBeVisible();

    // Wait for service worker registration & active controller
    const swControlled = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      await navigator.serviceWorker.ready;
      return Boolean(navigator.serviceWorker.controller);
    });
    if (!swControlled) {
      await page.reload();
      await expect(page.getByTestId("welcome-hero")).toBeVisible();
      await page.evaluate(async () => {
        if ("serviceWorker" in navigator) {
          await navigator.serviceWorker.ready;
        }
      });
    }

    try {
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByTestId("welcome-hero")).toBeVisible();

      await page.getByTestId("pack-tab-CHECK-R1").click();
      await page.getByTestId("play-case-CHECK-R1-PRE").click();
      await expect(page.getByRole("heading", { name: "Baseline Check (Form A)" })).toBeVisible();
      await expect(page.getByTestId("classify-play-board")).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });
});
