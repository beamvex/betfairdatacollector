import { Page, BrowserContext } from '@playwright/test';
import { ProcessedRaceLink } from './types';
import { formatInTimeZone } from 'date-fns-tz';
import { saveRaceHtml } from './savehtml';

export async function processRace(
  raceLink: ProcessedRaceLink, 
  currentTime: Date, 
  openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number; }>, 
  context: BrowserContext
) {
  const raceTime = new Date(raceLink.timestamp);
  const timeUntilRace = raceTime.getTime() - currentTime.getTime();
  const timeAfterRace = currentTime.getTime() - raceTime.getTime();

  // Open page 2 minutes before race if not already open
  if (timeUntilRace <= 120000 && timeUntilRace > 0 && !(raceLink.text in openPages)) {
    console.log(`Opening race at ${raceLink.text} (${formatInTimeZone(raceTime, 'Europe/London', 'HH:mm:ss')})`);
    const newPage = await context.newPage();
    await newPage.goto(`https://www.betfair.com/exchange/plus/${raceLink.href}`);
    openPages[raceLink.text] = { page: newPage, raceTime, lastSaveTime: 0 };
  }

  // Save HTML content every second for open races until 5 minutes after race start
  if (raceLink.text in openPages && timeAfterRace < 300000) {
    const pageInfo = openPages[raceLink.text];
    const now = Date.now();
    if (now - pageInfo.lastSaveTime >= 1000) { // Save every second
      try {
        await saveRaceHtml(pageInfo.page, new Date(), raceLink.text);
        pageInfo.lastSaveTime = now;
      } catch (error) {
        console.error(`Error saving HTML for race ${raceLink.text}:`, error);
      }
    }
  }

  // Close page 5 minutes after race
  if (timeAfterRace >= 300000 && raceLink.text in openPages) {
    console.log(`Closing race at ${raceLink.text}`);
    const pageInfo = openPages[raceLink.text];
    await pageInfo.page.close();
    delete openPages[raceLink.text];
  }
}
