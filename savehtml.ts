import { Page } from '@playwright/test';
import { insertRace, insertRaceData, findRace } from './db/database';

export async function saveRaceHtml(page: Page, saveTime: Date, raceName: string) {
  const html = await page.content();
  
  // Extract venue and race type from raceName
  // Example format: "14:30 Newmarket - 7f Handicap"
  const match = raceName.match(/\d{2}:\d{2}\s+([^-]+)\s*-\s*(.+)/);
  if (!match) {
    console.error(`Unable to parse race name: ${raceName}`);
    return;
  }
  
  const [, venue, raceType] = match;
  const raceTime = `${String(saveTime.getHours()).padStart(2, '0')}:${String(saveTime.getMinutes()).padStart(2, '0')}`;
  
  // Check if race exists
  const existingRaceId = await findRace(venue.trim(), saveTime, raceTime);
  
  let raceId: number;
  if (!existingRaceId) {
    // Insert new race
    raceId = await insertRace({
      venue: venue.trim(),
      race_date: saveTime,
      race_time: raceTime,
      race_name: raceName,
      race_type: raceType.trim()
    });
  } else {
    raceId = existingRaceId;
  }
  
  // Save race data
  await insertRaceData({
    race_id: raceId,
    raw_data: html
  });
  
  console.log(`Saved ${raceName} data to PostgreSQL (Race ID: ${raceId})`);
}
