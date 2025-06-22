import { ProcessedRaceLink, RaceLink } from "./types";
import { saveProcessedRaceLinks } from "./db/database";
import { getRaces } from "./getraces";
import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { updateUpcomingRaces } from "./updateUpcomingRaces";
import { acceptCookieConsent } from "./cookies";
import { login } from "./login";

import { RunContext } from "./interfaces";
import { Page } from "@playwright/test";
import { reinitializeBrowserIfNeeded } from "./browser";
import logger from "./logger";

export async function getUpcomingRaces(mainPage: Page): Promise<ProcessedRaceLink[]> {
  const raceLinks: RaceLink[] = await getRaces(mainPage);
  logger.info(`Found ${raceLinks.length} raw race links.`);

  const processedLinks: ProcessedRaceLink[] = processDatesToLocalTZ(raceLinks);
  logger.info(`Processed ${processedLinks.length} race links.`);

  // Save processed links to database
  await saveProcessedRaceLinks(processedLinks);
  logger.info(`Saved ${processedLinks.length} race links to database`);

  return [...processedLinks];
}

export async function runCycle(handles: RunContext): Promise<RunContext> {
  let { browser, context, mainPage, openPages } = handles;

  await reinitializeBrowserIfNeeded(handles);
  browser = handles.browser;
  context = handles.context;
  mainPage = handles.mainPage;
  openPages = handles.openPages;

  // Ensure mainPage and context are not null after potential re-initialization for subsequent operations
  if (!mainPage) {
    throw new Error("mainPage is null after re-initialization check. This should not happen.");
  }
  if (!context) {
    throw new Error("context is null after re-initialization check. This should not happen.");
  }

  logger.info("Navigating to race listing page...");
  await mainPage.goto("https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339");

  await acceptCookieConsent(mainPage);
  logger.info("Successfully navigated to race listing page.");

  await login(mainPage);

  let test = true;

  if (test) {
    return handles;
  }

  const upcomingRaces = await getUpcomingRaces(mainPage);

  // If no races found and it's after 10am, wait until 10am next day
  if (upcomingRaces.length === 0) {
    const now = new Date();
    const currentHour = now.getHours();

    if (currentHour >= 10) {
      // Calculate time until 10am tomorrow
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(10, 0, 0, 0);

      const msUntilTomorrow = tomorrow.getTime() - now.getTime();
      logger.info(
        `No races found after 10am. Waiting until 10am tomorrow (${msUntilTomorrow / 1000 / 60} minutes)...`,
      );
      await new Promise((resolve) => setTimeout(resolve, msUntilTomorrow));

      // Start a new cycle
      return runCycle(handles);
    }
  }

  logger.info("Updating upcoming races...");
  if (!browser) {
    throw new Error("Browser is null when trying to update upcoming races");
  }
  await updateUpcomingRaces(upcomingRaces, openPages, context!, mainPage!, browser);
  logger.info("Finished updating upcoming races for this cycle.");

  logger.info("Cycle complete. Refreshing race list in 5 minutes...");
  await new Promise((resolve) => setTimeout(resolve, 5 * 60 * 1000));

  return { browser, context, mainPage, openPages, upcomingRaces };
}
