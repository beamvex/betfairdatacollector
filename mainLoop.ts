import { Browser, BrowserContext, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";
import { ProcessedRaceLink, RaceLink } from "./types"; // Assuming RaceLink might be used by getRaces indirectly
import { getRaces } from "./getraces";
import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { updateUpcomingRaces } from "./updateUpcomingRaces";

export interface MainLoopHandles {
  browser: Browser | null;
  context: BrowserContext | null;
  mainPage: Page | null;
  openPages: Record<
    string,
    { page: Page; raceTime: Date; lastSaveTime: number }
  >;
  upcomingRaces: ProcessedRaceLink[];
}

export async function runCycle(
  handles: MainLoopHandles,
  setupBrowserFunc: () => Promise<{
    browser: Browser;
    context: BrowserContext;
    mainPage: Page;
  }>,
  acceptCookieConsentFunc: (page: Page) => Promise<void>
): Promise<MainLoopHandles> {
  let { browser, context, mainPage, openPages } = handles;

  if (!browser || !context || !mainPage || mainPage.isClosed()) {
    console.log(
      "Browser, context, or mainPage is invalid/closed, re-initializing..."
    );
    if (browser && browser.isConnected()) {
      await browser
        .close()
        .catch((e) => console.error("Error closing old browser:", e));
    }
    const newSetupResult = await setupBrowserFunc();
    browser = newSetupResult.browser;
    context = newSetupResult.context;
    mainPage = newSetupResult.mainPage;
    openPages = {}; // Reset open pages
    console.log("Re-initialization complete.");
  }

  // Ensure mainPage and context are not null after potential re-initialization for subsequent operations
  if (!mainPage) {
    throw new Error(
      "mainPage is null after re-initialization check. This should not happen."
    );
  }
  if (!context) {
    throw new Error(
      "context is null after re-initialization check. This should not happen."
    );
  }

  console.log("Navigating to race listing page...");
  await mainPage.goto(
    "https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339"
  );

  await acceptCookieConsentFunc(mainPage);
  console.log("Successfully navigated to race listing page.");

  const raceLinks: RaceLink[] = await getRaces(mainPage);
  console.log(`Found ${raceLinks.length} raw race links.`);

  const processedLinks: ProcessedRaceLink[] = processDatesToLocalTZ(raceLinks);
  console.log(`Processed ${processedLinks.length} race links.`);

  // __dirname will be the directory of the compiled mainLoop.js file
  const outputPath = path.join(__dirname, "race-links.json");
  fs.writeFileSync(outputPath, JSON.stringify(processedLinks, null, 2));
  console.log(`Saved ${processedLinks.length} race links to ${outputPath}`);

  let upcomingRaces: ProcessedRaceLink[] = [...processedLinks];

  console.log("Updating upcoming races...");
  await updateUpcomingRaces(
    upcomingRaces,
    openPages,
    context,
    mainPage,
    browser
  );
  console.log("Finished updating upcoming races for this cycle.");

  console.log("Cycle complete. Refreshing race list in 5 minutes...");
  await new Promise((resolve) => setTimeout(resolve, 5 * 60 * 1000));

  return { browser, context, mainPage, openPages, upcomingRaces };
}
