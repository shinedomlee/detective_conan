import { expect, test, type Locator, type Page } from "@playwright/test";

async function dragCardToZone(page: Page, card: Locator, zone: Locator): Promise<void> {
  const cardBox = await card.boundingBox();
  const zoneBox = await zone.boundingBox();
  if (!cardBox || !zoneBox) {
    throw new Error("Missing bounding box for pointer drag test");
  }
  const startX = cardBox.x + cardBox.width / 2;
  const startY = cardBox.y + cardBox.height / 2;
  const endX = zoneBox.x + zoneBox.width / 2;
  const endY = zoneBox.y + Math.min(zoneBox.height / 2, 120);

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 18, startY + 12, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 8 });
  await page.mouse.up();
}

test.describe("Standalone Component Sandboxes (PC-08)", () => {
  test("classify@1 supports both pointer drag-and-drop and tap-pick/tap-place", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/?sandbox=classify");
    await expect(page.getByTestId("classify-card-1")).toHaveAttribute("data-locked", "true");

    // 1. Tap-to-pick card 0 -> tap-to-place in "Saw it"
    await page.getByTestId("classify-card-0").click();
    await page.getByTestId("place-bin-saw").click();
    await expect(page.getByTestId("bin-saw").getByTestId("classify-card-0")).toBeVisible();

    // 2. Pointer drag card 2 -> drop in "Heard it"
    await dragCardToZone(
      page,
      page.getByTestId("classify-card-2"),
      page.getByTestId("bin-heard")
    );
    await expect(page.getByTestId("bin-heard").getByTestId("classify-card-2")).toBeVisible();

    await page.getByTestId("classify-submit-btn").click();
    await expect(page.getByTestId("sandbox-result-json")).toContainText('"status": "correct"');
    expect(errors).toEqual([]);
  });

  test("eliminate@1 crosses out non-matching suspects cleanly", async ({ page }) => {
    await page.goto("/?sandbox=eliminate");
    await page.getByTestId("suspect-card-ali").click();
    await page.getByTestId("suspect-card-raj").click();
    await page.getByTestId("eliminate-submit-btn").click();
    await expect(page.getByTestId("sandbox-result-json")).toContainText('"status": "correct"');
  });

  test("accuse@1 attaches clues and confidence level", async ({ page }) => {
    await page.goto("/?sandbox=accuse");
    await page.getByTestId("accuse-answer-mei").click();
    await page.getByTestId("accuse-clue-K1").click();
    await page.getByTestId("accuse-clue-K2").click();
    await page.getByTestId("accuse-conf-sure").click();
    await page.getByTestId("accuse-submit-btn").click();

    const jsonBox = page.getByTestId("sandbox-result-json");
    await expect(jsonBox).toContainText('"answer": "mei"');
    await expect(jsonBox).toContainText('"K1"');
    await expect(jsonBox).toContainText('"K2"');
    await expect(jsonBox).toContainText('"confidence": "sure"');
  });
});

