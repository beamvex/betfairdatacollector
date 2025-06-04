import { Browser, BrowserContext, Page } from "playwright";
import { chromium } from "playwright-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import * as fs from "fs";
import * as path from "path";
// date-fns-tz functions are not directly used in the snippet you provided for tuitest.ts,
// but keeping them if your other modules (like processDatesToLocalTZ) rely on them.
// import { formatInTimeZone } from 'date-fns-tz';
// import { set, addDays } from 'date-fns';

// Assuming tuitest.ts is in /home/robertf/develop/datacollector/
// and the other modules are in /home/robertf/develop/datacollector/tests/
import { RaceLink, ProcessedRaceLink } from "./types";
// import { saveRaceHtml } from './tests/savehtml'; // Not used in the main loop of example.spec.ts
// setup from the original test is replaced by setupBrowser.
import { updateUpcomingRaces } from "./updateUpcomingRaces";
// import { processRace } from './tests/processRace'; // Not directly called in the main loop of example.spec.ts, but by updateUpcomingRaces
import { handleError as originalHandleError } from "./handleerrors";
import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { getRaces } from "./getraces";

chromium.use(StealthPlugin());

async function setupBrowser(): Promise<{
  browser: Browser;
  context: BrowserContext;
  mainPage: Page;
}> {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true }); // Set headless: true for production/CI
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

// Local definition of acceptCookieConsent
async function acceptCookieConsent(page: Page) {
  console.log("Checking for cookie consent banner...");
  try {
    // Wait for the page to be somewhat stable before checking for the button
    await page.waitForLoadState("domcontentloaded", { timeout: 10000 });
    const button = page.locator("#onetrust-accept-btn-handler");
    if (await button.isVisible({ timeout: 5000 })) {
      console.log("Cookie consent button found. Clicking...");
      await button.click();
      // Wait for any navigation or dynamic content loading after accepting cookies
      await page.waitForLoadState("networkidle", { timeout: 15000 });
      console.log("Accepted cookie consent.");
    } else {
      console.log(
        "Cookie consent button not found or not visible within timeout."
      );
    }
  } catch (error) {
    console.warn(
      "Could not accept cookie consent (this might be okay if no banner appeared):",
      (error as Error).message
    );
  }
}

async function main() {
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let mainPage: Page | null = null;
  let openPages: Record<
    string,
    { page: Page; raceTime: Date; lastSaveTime: number }
  > = {};

  try {
    const setupResult = await setupBrowser();
    browser = setupResult.browser;
    context = setupResult.context;
    mainPage = setupResult.mainPage;

    while (true) {
      try {
        if (!browser || !context || !mainPage || mainPage.isClosed()) {
          console.log(
            "Browser, context, or mainPage is invalid/closed, re-initializing..."
          );
          if (browser && browser.isConnected()) {
            await browser
              .close()
              .catch((e) => console.error("Error closing old browser:", e));
          }
          const newSetupResult = await setupBrowser();
          browser = newSetupResult.browser;
          context = newSetupResult.context;
          mainPage = newSetupResult.mainPage;
          openPages = {}; // Reset open pages
          console.log("Re-initialization complete.");
        }

        console.log("Navigating to race listing page...");
        await mainPage.goto(
          "https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339"
        );

        await acceptCookieConsent(mainPage); // Ensure cookies are handled on the target page
        console.log("Successfully navigated to race listing page.");

        const raceLinks = await getRaces(mainPage);
        console.log(`Found ${raceLinks.length} raw race links.`);

        const processedLinks: ProcessedRaceLink[] =
          processDatesToLocalTZ(raceLinks);
        console.log(`Processed ${processedLinks.length} race links.`);

        const outputPath = path.join(__dirname, "tests", "race-links.json");
        fs.writeFileSync(outputPath, JSON.stringify(processedLinks, null, 2));
        console.log(
          `Saved ${processedLinks.length} race links to ${outputPath}`
        );

        let upcomingRaces: ProcessedRaceLink[] = [...processedLinks];

        console.log("Updating upcoming races...");
        // Pass the browser instance to updateUpcomingRaces if it needs to open new contexts/pages
        // and ensure it's correctly typed in updateUpcomingRaces.ts
        await updateUpcomingRaces(upcomingRaces, openPages, context, mainPage);
        console.log("Finished updating upcoming races for this cycle.");

        console.log("Cycle complete. Refreshing race list in 5 minutes...");
        await new Promise((resolve) => setTimeout(resolve, 5 * 60 * 1000));
      } catch (errorLoop) {
        console.error("Error in main loop:", errorLoop);
        if (browser && context && mainPage) {
          // Ensure originalHandleError is designed to work with a potentially closed browser/context
          // and can re-initialize them. It needs the 'browser' instance passed to it.
          const errorResult = await originalHandleError(
            errorLoop,
            openPages,
            context,
            browser,
            mainPage
          );
          openPages = errorResult.openPages;
          context = errorResult.context; // This context might be new
          mainPage = errorResult.mainPage; // This page might be new
          // browser might also be new if originalHandleError re-launches it.
          // Ensure originalHandleError returns the current browser instance if it changes it.
          if (errorResult.browser) browser = errorResult.browser;

          console.log("Recovered from error using handleError.");
        } else {
          console.error(
            "Cannot recover with handleError, browser/context/mainPage not available. Attempting full restart of browser setup..."
          );
          if (browser && browser.isConnected()) {
            await browser
              .close()
              .catch((e) =>
                console.error("Error closing browser during full recovery:", e)
              );
          }
          const newSetupResult = await setupBrowser(); // Re-initialize everything
          browser = newSetupResult.browser;
          context = newSetupResult.context;
          mainPage = newSetupResult.mainPage;
          openPages = {};
          console.log("Full browser setup restart complete.");
        }
      }
    }
  } catch (criticalError) {
    console.error(
      "Critical error in main execution, script will terminate:",
      criticalError
    );
  } finally {
    console.log("Script is ending. Performing cleanup...");
    if (context) {
      await saveCookies(context);
    }
    if (browser && browser.isConnected()) {
      await browser.close();
      console.log("Browser closed.");
    } else {
      console.log("Browser was already closed or not initialized.");
    }
  }
}

main().catch((e) => {
  console.error(
    "Unhandled critical error at the top level of main execution:",
    e
  );
  process.exit(1); // Exit with an error code
});
