import { expect, test, type Locator, type Page } from "@playwright/test";

async function advanceDialogue(page: Page): Promise<void> {
  const btn = page.getByTestId("dialogue-next-btn");
  await expect(btn).toHaveAttribute("data-typing", "false");
  await btn.click();
}

async function dragCardToZone(page: Page, card: Locator, zone: Locator): Promise<void> {
  await zone.scrollIntoViewIfNeeded();
  await card.scrollIntoViewIfNeeded();
  const cardBox = await card.boundingBox();
  const zoneBox = await zone.boundingBox();
  if (!cardBox || !zoneBox) {
    throw new Error("Missing bounding box for drag operation");
  }
  const startX = cardBox.x + cardBox.width / 2;
  const startY = cardBox.y + cardBox.height / 2;
  const endX = zoneBox.x + zoneBox.width / 2;
  const endY = zoneBox.y + Math.min(zoneBox.height / 2, 44);

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 18, startY + 12, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 8 });
  await page.mouse.up();
}

test.describe("Casebook Welcome Page & Case 1 Vertical Slice (CB1-01)", () => {
  test("displays casebook catalog with logic topics, multi-open curriculum breakdowns, pillar filters, and in-progress resume", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await expect(page.getByTestId("welcome-hero")).toContainText("Casebook 1 — Skyport Airport");

    // Verify Read-Aloud & S/M/L text scaling directly on the Welcome page
    await page.getByTestId("tts-toggle").click();
    await expect(page.getByTestId("tts-toggle")).toHaveAttribute("aria-pressed", "false");
    await page.getByTestId("tts-toggle").click();
    await expect(page.getByTestId("tts-toggle")).toHaveAttribute("aria-pressed", "true");

    const heroDesc = page.locator(".welcome-hero__desc");
    await page.getByTestId("size-s").click();
    const smallSize = await heroDesc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    await page.getByTestId("size-l").click();
    const largeSize = await heroDesc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(largeSize).toBeGreaterThan(smallSize);
    await page.getByTestId("size-m").click();

    // All 8 Casebook 1 cases rendered and playable
    await expect(page.locator("[data-testid^='case-card-']")).toHaveCount(8);
    await expect(page.getByTestId("welcome-hero")).toContainText("8 / 8 cases ready");
    await expect(page.getByTestId("play-case-CB1-01")).toHaveText("Play Case");
    await expect(page.getByTestId("play-case-CB1-02")).toHaveText("Play Case");
    await expect(page.getByTestId("play-case-CB1-08")).toHaveText("Play Case");

    // Case 1 shows both kid-friendly topic chips and formal reasoning subtitles
    const case1Card = page.getByTestId("case-card-CB1-01");
    await expect(case1Card).toContainText("F1 · See vs think");
    await expect(case1Card).toContainText("Observation vs inference; source of knowledge");
    await expect(case1Card).toContainText("D1 · Rule out");
    await expect(case1Card).toContainText("Elimination");

    // Expand "What this teaches" on two cases concurrently (non-exclusive <details>)
    const teach1 = page.getByTestId("case-teach-CB1-01");
    const teach2 = page.getByTestId("case-teach-CB1-02");
    await teach1.locator("summary").click();
    await teach2.locator("summary").click();
    await expect(teach1).toHaveAttribute("open", "");
    await expect(teach2).toHaveAttribute("open", "");
    await expect(teach1).toContainText("Tag short, single-clause sentences");

    // Filter by Foundation pillar, then reset to All Topics
    await page.getByTestId("filter-pillar-F").click();
    await expect(page.locator("[data-testid^='case-card-']")).toHaveCount(5);
    await expect(page.getByTestId("case-card-CB1-05")).toBeHidden();
    await page.getByTestId("filter-pillar-all").click();
    await expect(page.locator("[data-testid^='case-card-']")).toHaveCount(8);

    // Enter Case 1 via hero CTA, test browser Back/Forward (popstate), then TopBar back button
    await page.getByTestId("welcome-hero-cta").click();
    await expect(page).toHaveURL(/\?case=CB1-01/);
    await expect(page.getByRole("heading", { name: "The Lost Boarding Pass" })).toBeVisible();
    await advanceDialogue(page);

    await page.goBack();
    await expect(page.getByTestId("welcome-hero")).toBeVisible();
    await expect(page.getByTestId("case-card-CB1-01")).toContainText("In Progress");
    await page.goForward();
    await expect(page).toHaveURL(/\?case=CB1-01/);
    await expect(page.getByTestId("dialogue-text")).toContainText("Case closed");

    await page.getByTestId("back-to-cases-btn").click();
    await expect(page.getByTestId("play-case-CB1-01")).toHaveText("Continue Case");

    await page.getByTestId("play-case-CB1-01").click();
    await expect(page.getByTestId("dialogue-text")).toContainText("Case closed");
    expect(errors).toEqual([]);
  });

  test("plays full Case 1 with settings, traps, hints, reload recovery, star cost, unproved gate, backup export/import, Parent Peek, and Debug Overlay", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/");
    await page.getByTestId("play-case-CB1-01").click();
    await expect(page.getByRole("heading", { name: "The Lost Boarding Pass" })).toBeVisible();

    // Verify Read-Aloud & Text Size controls (EN-09, NF-06)
    await page.getByTestId("tts-toggle").click();
    await expect(page.getByTestId("tts-toggle")).toHaveAttribute("aria-pressed", "false");
    await page.getByTestId("tts-toggle").click();
    await expect(page.getByTestId("tts-toggle")).toHaveAttribute("aria-pressed", "true");

    await page.getByTestId("size-l").click();
    await expect(page.locator("main.stage-main--l")).toBeVisible();
    await page.getByTestId("size-m").click();
    await expect(page.locator("main.stage-main--m")).toBeVisible();

    // Advance through Hook (4 dialogue lines)
    for (let i = 0; i < 4; i++) {
      await advanceDialogue(page);
    }

    // Model beat (@demo item 2)
    await expect(page.getByTestId("classify-demo-board")).toBeVisible();
    await page.getByRole("button", { name: "Got it — my turn" }).click();

    // Watson explains item 2 -> Next line to enter Try beat
    await advanceDialogue(page);
    await expect(page.getByTestId("classify-play-board")).toBeVisible();
    await expect(page.getByTestId("classify-card-1")).toHaveAttribute("data-locked", "true");

    // 1. Place cards via mixed drag & tap, deliberately triggering BOTH F1-T3 & F1-T1
    await dragCardToZone(page, page.getByTestId("classify-card-0"), page.getByTestId("bin-saw"));
    const tapPlacements: Array<[number, string]> = [
      [2, "saw"], // wrong -> F1-T3
      [3, "saw"],
      [4, "heard"],
      [5, "saw"], // wrong -> F1-T1
    ];
    for (const [cardIdx, binId] of tapPlacements) {
      await page.getByTestId(`classify-card-${cardIdx}`).click();
      await page.getByTestId(`place-bin-${binId}`).click();
    }

    // First submit catches F1-T3 on item 3 (index 2)
    await page.getByTestId("classify-submit-btn").click();
    await expect(page.getByTestId("dialogue-text")).toContainText("someone who told her");
    await advanceDialogue(page);
    await expect(page.getByTestId("host-feedback-banner")).toContainText("F1-T3");
    await expect(page.getByTestId("bin-saw").getByTestId("classify-card-2")).toContainText("Check source!");

    // Fix card 2 (move to heard), leave card 5 wrong to trigger F1-T1
    await page.getByTestId("classify-card-2").click();
    await page.getByTestId("place-bin-heard").click();
    await page.getByTestId("classify-submit-btn").click();
    await expect(page.getByTestId("dialogue-text")).toContainText("Did she see him drop it");

    // Return from F1-T1 feedback -> sticky banner + draft preserved + wrong marker shown
    await advanceDialogue(page);
    await expect(page.getByTestId("host-feedback-banner")).toContainText("F1-T1");
    await expect(page.getByTestId("bin-saw").getByTestId("classify-card-5")).toContainText("Check source!");

    // Wait briefly for debounced snapshot write, then verify mid-case reload recovery (EN-04)
    await page.waitForTimeout(150);
    await page.reload();
    await expect(page.getByTestId("classify-play-board")).toBeVisible();
    await expect(page.getByTestId("bin-saw").getByTestId("classify-card-5")).toBeVisible();

    // Use Hint 1 (non-worked) -> clears trap banner and surfaces Hint 1
    await page.getByTestId("hint-btn").click();
    await expect(page.getByTestId("host-feedback-banner")).toContainText("Watson Hint 1");

    // Move card 5 from "saw" to "thinks" via tap-pick/tap-place and submit cleanly
    await page.getByTestId("classify-card-5").locator("button").first().click();
    await page.getByTestId("place-bin-thinks").click();
    await page.getByTestId("classify-submit-btn").click();

    // Clue K1 unlocked -> Watson says K1 is a big clue
    await expect(page.getByTestId("clue-count-badge")).toHaveText("1");

    // Open Clue Board <dialog> and verify K1 appears, then close
    await page.getByTestId("dock-clues-btn").click();
    await expect(page.getByTestId("evidence-drawer")).toBeVisible();
    await expect(page.getByTestId("drawer-clue-K1")).toBeVisible();
    await page.getByTestId("close-drawer-btn").click();
    await expect(page.getByTestId("evidence-drawer")).toBeHidden();

    // Advance into Prove beat (K2 added + eliminate@1)
    await advanceDialogue(page);
    await expect(page.getByTestId("clue-count-badge")).toHaveText("2");
    await expect(page.getByTestId("eliminate-board")).toBeVisible();

    // Test @worked-item level-3 hint on eliminate@1 (PC-04) — locks first wrong suspect (Ali)
    await page.getByTestId("hint-btn").click();
    await expect(page.getByTestId("suspect-locked-ali")).toBeVisible();
    await page.getByTestId("suspect-card-raj").click();
    await page.getByTestId("eliminate-submit-btn").click();

    // Watson prompts for accusation -> Next line -> accuse@1
    await advanceDialogue(page);
    await expect(page.getByTestId("accuse-board")).toBeVisible();

    // Wrong accusation (Ali) deducts 1 star at R1 (TA-08: 3 -> 2 stars)
    await page.getByTestId("accuse-answer-ali").click();
    await page.getByTestId("accuse-clue-K1").click();
    await page.getByTestId("accuse-submit-btn").click();
    await expect(page.getByTestId("dialogue-text")).toContainText("which flight");
    await expect(page.getByTestId("stars-display")).toHaveAttribute(
      "aria-label",
      "2 of 3 reputation stars"
    );
    await advanceDialogue(page);
    await expect(page.getByTestId("accuse-board")).toBeVisible();

    // Rank 1 Watson Proof-Check Gate: right answer (Mei) with incomplete clues (only K1) intercepts cleanly with 0 extra star cost
    await page.getByTestId("accuse-answer-mei").click();
    await page.getByTestId("accuse-submit-btn").click();
    await expect(page.getByTestId("watson-proof-intercept")).toBeVisible();
    await expect(page.getByTestId("stars-display")).toHaveAttribute(
      "aria-label",
      "2 of 3 reputation stars"
    );

    // Attach K2 and choose Sure -> proved!
    await page.getByTestId("accuse-clue-K2").click();
    await page.getByTestId("accuse-conf-sure").click();
    await page.getByTestId("accuse-submit-btn").click();

    // Mei celebrates -> Next line -> Casebook Card Award (Name beat) -> Carry beat -> End
    await expect(page.getByTestId("dialogue-text")).toContainText("boarding pass for Tokyo");
    await advanceDialogue(page);

    await expect(page.getByTestId("casebook-card-award")).toContainText("See vs think");
    await page.getByTestId("wrap-continue-btn").click();

    await expect(page.getByTestId("carry-prompt-card")).toBeVisible();
    await page.getByTestId("wrap-continue-btn").click();

    // End view: Export Backup JSON, Reset Case, then Import Backup JSON (EN-17)
    await expect(page.getByRole("heading", { name: "Case CB1-01 Complete!" })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export Save JSON" }).click(),
    ]);
    const backupPath = await download.path();
    expect(backupPath).toBeTruthy();

    await page.getByTestId("restart-case-btn").click();
    await expect(page.getByTestId("dialogue-next-btn")).toBeVisible();

    // Trigger Debug Overlay via 5 taps (EN-19) -> Import JSON backup to restore completed state
    const verBtn = page.getByTestId("version-badge");
    for (let i = 0; i < 5; i++) {
      await verBtn.click();
    }
    await expect(page.getByTestId("debug-overlay")).toBeVisible();
    await page.getByLabel("Import save JSON in debug overlay").setInputFiles(backupPath!);
    await expect(page.getByRole("heading", { name: "Case CB1-01 Complete!" })).toBeVisible();
    await page.getByTestId("debug-overlay").getByRole("button", { name: "Close" }).click();

    // Parent Peek telemetry check
    await page.getByTestId("wrap-parent-btn").click();
    const parentPanel = page.getByTestId("parent-peek-panel");
    await expect(parentPanel).toContainText("F1.R1.a");
    await expect(parentPanel).toContainText("D1.R1.a");
    await expect(parentPanel).toContainText("Proved (SURE)");
    await expect(parentPanel).toContainText("F1-T3");
    await expect(parentPanel).toContainText("F1-T1");
    await expect(parentPanel).toContainText("2 / 3 stars");

    // Navigate back to Welcome Casebook page and verify Solved status + Welcome backup export/import
    await page.getByTestId("wrap-player-btn").click();
    await page.getByTestId("wrap-back-cases-btn").click();
    await expect(page.getByTestId("case-card-CB1-01")).toContainText("Solved (2/3 stars)");
    await expect(page.getByTestId("play-case-CB1-01")).toHaveText("Review / Replay");

    const [welcomeDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByLabel("Save backup").getByRole("button", { name: "Export Save JSON" }).click(),
    ]);
    const welcomeBackupPath = await welcomeDownload.path();
    expect(welcomeBackupPath).toBeTruthy();

    await page.getByLabel("Import save JSON on welcome page").setInputFiles(welcomeBackupPath!);
    await expect(page.getByLabel("Save backup").getByRole("status")).toContainText(
      "Save file restored cleanly!"
    );

    expect(errors).toEqual([]);
  });
});
