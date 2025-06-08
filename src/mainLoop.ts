import { Browser, BrowserContext, Page } from "playwright";
import { ProcessedRaceLink, RaceLink } from "./types";
import { saveProcessedRaceLinks } from "./db/database";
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
  setupBrowserFunc: (runContext: MainLoopHandles) => Promise<void>,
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
    await setupBrowserFunc(handles);
    browser = handles.browser;
    context = handles.context;
    mainPage = handles.mainPage;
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

  // Save processed links to database
  await saveProcessedRaceLinks(processedLinks);
  console.log(`Saved ${processedLinks.length} race links to database`);

  let upcomingRaces: ProcessedRaceLink[] = [...processedLinks];

  console.log("Updating upcoming races...");
  if (!browser) {
    throw new Error("Browser is null when trying to update upcoming races");
  }
  await updateUpcomingRaces(
    upcomingRaces,
    openPages,
    context!,
    mainPage!,
    browser
  );
  console.log("Finished updating upcoming races for this cycle.");

  console.log("Cycle complete. Refreshing race list in 5 minutes...");
  await new Promise((resolve) => setTimeout(resolve, 5 * 60 * 1000));

  return { browser, context, mainPage, openPages, upcomingRaces };
}
