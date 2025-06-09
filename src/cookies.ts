import { Page } from "playwright";
import logger from "./logger";

export async function acceptCookieConsent(page: Page) {
  logger.info("Checking for cookie consent banner...");
  try {
    await page.waitForLoadState("domcontentloaded", { timeout: 10000 });
    const button = page.locator("#onetrust-accept-btn-handler");
    if (await button.isVisible({ timeout: 5000 })) {
      logger.info("Cookie consent button found. Clicking...");
      await button.click();
      await page.waitForLoadState("networkidle", { timeout: 15000 });
      logger.info("Accepted cookie consent.");
    } else {
      logger.info(
        "Cookie consent button not found or not visible within timeout.",
      );
    }
  } catch (error) {
    logger.error(
      "Could not accept cookie consent (this might be okay if no banner appeared):",
      (error as Error).message,
    );
  }
}
