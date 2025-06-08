import { Browser, BrowserContext, Page } from "playwright";
import { RunContext } from "./interfaces";
import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";

export async function setupBrowser(): Promise<{
  browser: Browser;
  context: BrowserContext;
  mainPage: Page;
}> {
  chromium.use(StealthPlugin());

  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true });

  console.log("Creating new browser context...");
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
      console.log(`Cookies loaded successfully from ${cookiesFilePath}.`);
    } else {
      console.log(
        `Cookies file not found at ${cookiesFilePath}. Starting with a fresh session.`
      );
    }
  } catch (error) {
    console.error(`Error loading cookies from ${cookiesFilePath}:`, error);
  }

  console.log("Creating new page...");
  const mainPage = await context.newPage();
  return { browser, context, mainPage };
}

export async function saveCookies(context: BrowserContext) {
  const cookiesFilePath = path.join(__dirname, "cookies.json");
  try {
    const cookies = await context.cookies();
    fs.writeFileSync(cookiesFilePath, JSON.stringify(cookies, null, 2));
    console.log(`Cookies saved successfully to ${cookiesFilePath}.`);
  } catch (error) {
    console.error(`Error saving cookies to ${cookiesFilePath}:`, error);
  }
}

export async function cleanUp(runContext: RunContext) {
  console.log("Script is ending. Performing cleanup...");
  if (runContext.context) {
    await saveCookies(runContext.context);
  }
  if (runContext.browser?.isConnected()) {
    await runContext.browser.close();
    console.log("Browser closed.");
  } else {
    console.log("Browser was already closed or not initialized.");
  }
}
