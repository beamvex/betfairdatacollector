import { BrowserContext } from "playwright";
import { RunContext } from "./interfaces";
import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
import logger from "./logger";

export async function setupBrowser(runContext: RunContext): Promise<void> {
  chromium.use(StealthPlugin());

  logger.info("Launching browser...");
  const browser = await chromium.launch({ headless: true });

  logger.info("Creating new browser context...");
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36",
  });

  // Load cookies if they exist
  const cookiesFilePath = path.join(__dirname, "cookies.json");
  try {
    if (fs.existsSync(cookiesFilePath)) {
      const cookies = JSON.parse(fs.readFileSync(cookiesFilePath, "utf8"));
      await context.addCookies(cookies);
      logger.info(`Cookies loaded successfully from ${cookiesFilePath}.`);
    } else {
      logger.info(`Cookies file not found at ${cookiesFilePath}. Starting with a fresh session.`);
    }
  } catch (error) {
    logger.error(`Error loading cookies from ${cookiesFilePath}:`, error);
  }

  logger.info("Creating new page...");
  runContext.mainPage = await context.newPage();
  runContext.browser = browser;
  runContext.context = context;
}

export async function reinitializeBrowserIfNeeded(runContext: RunContext): Promise<void> {
  const { browser, context, mainPage } = runContext;

  if (!browser || !context || !mainPage || mainPage.isClosed()) {
    logger.info("Browser, context, or mainPage is invalid/closed, re-initializing...");
    if (browser && browser.isConnected()) {
      await browser.close().catch((e) => logger.error("Error closing old browser:", e));
    }
    await setupBrowser(runContext);
    runContext.openPages = {}; // Reset open pages
    logger.info("Re-initialization complete.");
  }
}

export async function saveCookies(context: BrowserContext) {
  const cookiesFilePath = path.join(__dirname, "cookies.json");
  try {
    const cookies = await context.cookies();
    fs.writeFileSync(cookiesFilePath, JSON.stringify(cookies, null, 2));
    logger.info(`Cookies saved successfully to ${cookiesFilePath}.`);
  } catch (error) {
    logger.error(`Error saving cookies to ${cookiesFilePath}:`, error);
  }
}

export async function cleanUp(runContext: RunContext) {
  logger.info("Script is ending. Performing cleanup...");
  if (runContext.context) {
    await saveCookies(runContext.context);
  }
  if (runContext.browser?.isConnected()) {
    await runContext.browser.close();
    logger.info("Browser closed.");
  } else {
    logger.info("Browser was already closed or not initialized.");
  }
}
