import { Page, BrowserContext, Browser } from "@playwright/test";
import { ProcessedRaceLink } from "./types";
import { formatInTimeZone } from "date-fns-tz";
import { updateApiState } from "./apiServer";
import { processRace } from "./processRace";
import logger from "./logger";

export async function updateUpcomingRaces(
  upcomingRaces: ProcessedRaceLink[],
  openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>,
  context: BrowserContext,
  mainPage: Page,
  browser: Browser,
) {
  let loopCounter = 0;
  while (true) {
    const currentTime = new Date();

    // Remove past races and sort remaining ones
    let nextRace;
    let secondsUntilNext;
    ({ nextRace, secondsUntilNext, upcomingRaces } = processAndSort(upcomingRaces, currentTime));

    // Display the first 5 upcoming races every 15 loops
    if (upcomingRaces.length > 0 && loopCounter % 15 === 0) {
      logger.info("Upcoming races:");
      upcomingRaces.slice(0, 5).forEach((race, idx) => {
        const raceTime = new Date(race.timestamp);

        const timeStr = formatInTimeZone(raceTime, "Europe/London", "HH:mm:ss");
        const secs = Math.floor((raceTime.getTime() - currentTime.getTime()) / 1000);
        logger.info(
          `${String(idx + 1).padStart(2)}. ${timeStr} | ${race.text.padEnd(25)} | ${secs} seconds`,
        );
      });
    } else if (upcomingRaces.length === 0) {
      logger.info("No upcoming races");
      return upcomingRaces;
    }
    loopCounter++;

    logger.info(
      `${
        nextRace
          ? `Next race at ${nextRace.text} (${formatInTimeZone(new Date(nextRace.timestamp), "Europe/London", "HH:mm:ss")}) - ${secondsUntilNext} seconds remaining`
          : "No upcoming races"
      }`,
    );

    for (const raceLink of upcomingRaces) {
      await processRace(raceLink, currentTime, openPages, context);
    }

    // Close pages 5 minutes after their race time
    for (const [raceText, pageInfo] of Object.entries(openPages)) {
      if (currentTime.getTime() - pageInfo.raceTime.getTime() >= 300000) {
        logger.info(`Closing race at ${raceText}`);
        await pageInfo.page.close();
        delete openPages[raceText];
      }
    }

    // Wait 1 second before next check
    await mainPage.waitForTimeout(1000);

    // Update API state after each cycle
    updateApiState({ browser, context, mainPage, openPages, upcomingRaces });
  }
  return upcomingRaces;
}

export function processAndSort(upcomingRaces: ProcessedRaceLink[], currentTime: Date) {
  upcomingRaces = upcomingRaces
    .filter((race) => {
      const raceTime = new Date(race.timestamp);
      const fiveMinutesAgo = new Date(currentTime.getTime() - 5 * 60 * 1000);
      return raceTime.getTime() > fiveMinutesAgo.getTime();
    })
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Find the next upcoming race (will be the first one after filtering and sorting)
  const nextRace = upcomingRaces[0];

  // Calculate seconds until next race
  const secondsUntilNext = nextRace
    ? Math.floor((new Date(nextRace.timestamp).getTime() - currentTime.getTime()) / 1000)
    : 0;
  return { nextRace, secondsUntilNext, upcomingRaces };
}
