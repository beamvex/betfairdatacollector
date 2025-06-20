import { Page } from "playwright";
import logger from "./logger";
import * as fs from "fs";

export async function login(page: Page): Promise<void> {
  const username = process.env.BETFAIR_USERNAME;
  const password = process.env.BETFAIR_PASSWORD;

  if (!username || !password) {
    logger.info("No login credentials provided, continuing as guest");
    return;
  }

  try {
    try {
      await page.waitForSelector("a.ssc-depb", { timeout: 5000 });
    } catch (error) {
      logger.error("Didnt find deposit button:", error);
      // Continue execution even if login fails
    }

    // Check if already logged in by looking for login button
    const loginButton = await page.locator("#ssc-lis").count();
    if (loginButton === 0) {
      logger.info("Already logged in");
      return;
    }

    logger.info("Logging in to Betfair...");

    // Wait for and fill login form
    await page.waitForSelector("#ssc-lis");
    await page.fill("input[name='username']", username);
    await page.fill("input[name='password']", password);

    // Submit form
    await page.click("#ssc-lis");

    // Wait for login to complete
    await page.waitForSelector("a.ssc-depb", { timeout: 5000 });

    logger.info("Successfully logged in to Betfair");
  } catch (error) {
    logger.error("Failed to login:", error);
    // Continue execution even if login fails

    // save html to file
    const html = await page.content();
    fs.writeFileSync(`login-failure-${Date.now()}.html`, html);

    // Take a screenshot after failed login
    await page.screenshot({ path: `login-failure-${Date.now()}.png` });
  }
}
