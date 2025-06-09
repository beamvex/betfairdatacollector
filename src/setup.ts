import { Browser, BrowserContext, Page } from "@playwright/test";
import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
import logger from "./logger";

// Add stealth plugin
chromium.use(StealthPlugin());

export async function setup(browser: Browser, use: (context: BrowserContext) => Promise<void>) {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36",
  });

  // Load cookies if they exist
  try {
    const cookiesFile = path.join(__dirname, "cookies.json");
    if (fs.existsSync(cookiesFile)) {
      const cookies = JSON.parse(fs.readFileSync(cookiesFile, "utf8"));
      await context.addCookies(cookies);
    }
  } catch (error) {
    logger.error("Error loading cookies:", error);
  }

  await use(context);
  return context;
}

export async function acceptCookieConsent(page: Page) {
  try {
    const button = page.locator("#onetrust-accept-btn-handler");
    if (await button.isVisible({ timeout: 5000 })) {
      await button.click();
    }
  } catch (error) {
    // Ignore any errors - button might not be present
    logger.debug("Error accepting cookie consent:", error);
  }
}
