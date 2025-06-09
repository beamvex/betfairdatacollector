import { Page } from "@playwright/test";
import { insertRace, insertRaceData, findRace } from "./src/db/database";
import { formatInTimeZone } from "date-fns-tz";
import logger from "./logger";

export async function saveRaceHtml(
  page: Page,
  saveTime: Date,
  raceName: string,
) {
  const selector =
    "#main-wrapper > div > div.scrollable-panes-height-taker > div > ui-view > div";

  let html = await page.locator(selector).innerHTML();

  const venue = "betfair";
  const raceType = "greyhound";

  const raceTime = `${String(saveTime.getHours()).padStart(2, "0")}:${String(saveTime.getMinutes()).padStart(2, "0")}`;

  // Check if race exists
  const existingRaceId = await findRace(
    venue.trim(),
    raceTime,
    formatInTimeZone(saveTime, "Europe/London", "yyyy-MM-dd"),
  );

  let raceId: number;
  if (!existingRaceId) {
    // Insert new race
    raceId = await insertRace({
      venue: venue.trim(),
      race_date: saveTime,
      race_time: raceTime,
      race_day: formatInTimeZone(saveTime, "Europe/London", "yyyy-MM-dd"),
      race_name: raceName,
      race_type: raceType.trim(),
    });
  } else {
    raceId = existingRaceId;
  }

  // Save race data
  const dataId = await insertRaceData({
    race_id: raceId,
    raw_data: html,
  });

  logger.info(
    `Saved ${raceName} data to PostgreSQL (Race ID: ${raceId}, Data ID: ${dataId})`,
  );
}
