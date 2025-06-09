import { Page } from "playwright";

export async function acceptCookieConsent(page: Page) {
  console.log("Checking for cookie consent banner...");
  try {
    await page.waitForLoadState("domcontentloaded", { timeout: 10000 });
    const button = page.locator("#onetrust-accept-btn-handler");
    if (await button.isVisible({ timeout: 5000 })) {
      console.log("Cookie consent button found. Clicking...");
      await button.click();
      await page.waitForLoadState("networkidle", { timeout: 15000 });
      console.log("Accepted cookie consent.");
    } else {
      console.log(
        "Cookie consent button not found or not visible within timeout.",
      );
    }
  } catch (error) {
    console.warn(
      "Could not accept cookie consent (this might be okay if no banner appeared):",
      (error as Error).message,
    );
  }
}
