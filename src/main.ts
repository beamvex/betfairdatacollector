import { Browser, BrowserContext, Page } from "playwright";
import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
import { MainLoopHandles, runCycle } from "./mainLoop";
import { startApiServer, updateApiState } from "./apiServer";
import { handleError as originalHandleError } from "./handleerrors";
import { banner } from "./tuitools";

chromium.use(StealthPlugin());

export interface RunContext {
  browser: Browser | null;
  context: BrowserContext | null;
  mainPage: Page | null;
  openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;
}

async function setupBrowser(): Promise<{ browser: Browser; context: BrowserContext; mainPage: Page }> {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true });
  
  console.log("Creating new browser context...");
  const context = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36",
  });

  // Load cookies if they exist
  const cookiesFilePath = path.join(__dirname, "cookies.json");
  try {
    if (fs.existsSync(cookiesFilePath)) {
      const cookies = JSON.parse(fs.readFileSync(cookiesFilePath, "utf8"));
      await context.addCookies(cookies);
      console.log(`Cookies loaded successfully from ${cookiesFilePath}.`);
    } else {
      console.log(`Cookies file not found at ${cookiesFilePath}. Starting with a fresh session.`);
    }
  } catch (error) {
    console.error(`Error loading cookies from ${cookiesFilePath}:`, error);
  }

  console.log("Creating new page...");
  const mainPage = await context.newPage();
  return { browser, context, mainPage };
}

async function saveCookies(context: BrowserContext) {
  const cookiesFilePath = path.join(__dirname, "cookies.json");
  try {
    const cookies = await context.cookies();
    fs.writeFileSync(cookiesFilePath, JSON.stringify(cookies, null, 2));
    console.log(`Cookies saved successfully to ${cookiesFilePath}.`);
  } catch (error) {
    console.error(`Error saving cookies to ${cookiesFilePath}:`, error);
  }
}

async function acceptCookieConsent(page: Page) {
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
      console.log("Cookie consent button not found or not visible within timeout.");
    }
  } catch (error) {
    console.warn(
      "Could not accept cookie consent (this might be okay if no banner appeared):",
      (error as Error).message
    );
  }
}

async function mainProcess(runContext: RunContext) {
  try {
    banner();
    let handles: MainLoopHandles = {
      browser: runContext.browser!,
      context: runContext.context!,
      mainPage: runContext.mainPage!,
      openPages: runContext.openPages,
      upcomingRaces: [],
    };

    const updatedHandles = await runCycle(handles, setupBrowser, acceptCookieConsent);
    runContext.browser = updatedHandles.browser;
    runContext.context = updatedHandles.context;
    runContext.mainPage = updatedHandles.mainPage;
    runContext.openPages = updatedHandles.openPages;

    updateApiState({
      browser: runContext.browser,
      context: runContext.context,
      mainPage: runContext.mainPage,
      openPages: runContext.openPages,
      upcomingRaces: updatedHandles.upcomingRaces,
    });
  } catch (error) {
    await handleLoopError(error, runContext);
  }
}

async function handleLoopError(error: unknown, runContext: RunContext) {
  console.error("Error in main loop:", error);
  
  if (runContext.browser && runContext.context && runContext.mainPage) {
    const errorResult = await originalHandleError(
      error,
      runContext.openPages,
      runContext.context,
      runContext.browser,
      runContext.mainPage
    );

    runContext.openPages = errorResult.openPages;
    runContext.context = errorResult.context;
    runContext.mainPage = errorResult.mainPage;
    if (errorResult.browser) runContext.browser = errorResult.browser;

    console.log("Recovered from error using handleError.");
  } else {
    console.error("Cannot recover with handleError, attempting full restart...");
    if (runContext.browser?.isConnected()) {
      await runContext.browser.close().catch(e => 
        console.error("Error closing browser during full recovery:", e)
      );
    }
    const setup = await setupBrowser();
    runContext.browser = setup.browser;
    runContext.context = setup.context;
    runContext.mainPage = setup.mainPage;
    runContext.openPages = {};
    console.log("Full browser setup restart complete.");
  }
}

async function cleanUp(runContext: RunContext) {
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

async function main() {
  const runContext: RunContext = {
    browser: null,
    context: null,
    mainPage: null,
    openPages: {},
  };

  await startApiServer();

  try {
    const setup = await setupBrowser();
    runContext.browser = setup.browser;
    runContext.context = setup.context;
    runContext.mainPage = setup.mainPage;
    while (true) {
      await mainProcess(runContext);
    }
  } catch (error) {
    console.error("Critical error in main execution:", error);
  } finally {
    await cleanUp(runContext);
  }
}

main().catch(error => {
  console.error("Unhandled error at top level:", error);
  process.exit(1);
});

