import { test as base, expect, Page } from '@playwright/test';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as fs from 'fs';
import * as path from 'path';
import { formatInTimeZone } from 'date-fns-tz';
import { set, addDays } from 'date-fns';

interface RaceLink {
  href: string;
  text: string;
}

interface ProcessedRaceLink extends RaceLink {
  timestamp: string;
}

const test = base.extend({
  context: async ({ browser }, use) => {
    const context = await setup(browser, use);

    // Save cookies after the test
    try {
      const cookies = await context.cookies();
      fs.writeFileSync(
        path.join(__dirname, 'cookies.json'),
        JSON.stringify(cookies, null, 2)
      );
    } catch (error) {
      console.error('Error saving cookies:', error);
    }

    await context.close();
  },
  page: async ({ context }, use) => {
    const page = await context.newPage();
    await use(page);
  },
});


test('collect race links continuously', async ({ browser }) => {
  let context = await browser.newContext();
  let mainPage = await context.newPage();
  let openPages: Record<string, { page: Page, raceTime: Date, lastSaveTime: number }> = {};

  while (true) {
    try {
      // Create a new context and page if needed
      if (!context) {
        context = await browser.newContext({
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36'
        });
        mainPage = await context.newPage();
      }

      // Accept cookies if present
      await mainPage.goto('https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339');
      await acceptCookieConsent(mainPage);

      // Navigate to the race listing page
      await mainPage.goto('https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339');
      await mainPage.waitForLoadState('networkidle');


      const raceLinks = await getRaces(mainPage);

      // Filter and process race links
      const processedLinks: ProcessedRaceLink[] = processDatesToLocalTZ(raceLinks);

      // Save to JSON file
      const outputPath = path.join(__dirname, 'race-links.json');
      fs.writeFileSync(outputPath, JSON.stringify(processedLinks, null, 2));
      console.log(`Saved ${processedLinks.length} race links to ${outputPath}`);

      // Update upcoming races
      let upcomingRaces: ProcessedRaceLink[] = [...processedLinks]; // Create a copy of race links to modify
      
      upcomingRaces = await updateUpcomingRaces(upcomingRaces, openPages, context, mainPage);

      // Refresh race list every 5 minutes
      console.log('Refreshing race list in 5 minutes...');
      await new Promise(resolve => setTimeout(resolve, 5 * 60 * 1000));
      
    } catch (error) {
      ({ openPages, context, mainPage } = await handleError(error, openPages, context, browser, mainPage));
    }
  }
});


// Helper function to save HTML content
async function saveRaceHtml(page: Page, saveTime: Date, raceName: string) {
  const html = await page.content();
  const year = saveTime.getFullYear();
  const month = String(saveTime.getMonth() + 1).padStart(2, '0');
  const day = String(saveTime.getDate()).padStart(2, '0');
  const hour = String(saveTime.getHours()).padStart(2, '0');
  const minute = String(saveTime.getMinutes()).padStart(2, '0');
  const second = String(saveTime.getSeconds()).padStart(2, '0');
  const ms = String(saveTime.getMilliseconds()).padStart(3, '0');

  // Create base directory for the race
  const raceDir = path.join(__dirname, 'race-data', String(year), month, day, raceName.replace(/[^a-z0-9]/gi, '_'));
  await fs.promises.mkdir(raceDir, { recursive: true });

  // Save with timestamp as filename
  const timestamp = `${hour}${minute}${second}_${ms}`;
  const filePath = path.join(raceDir, `${timestamp}.html`);
  await fs.promises.writeFile(filePath, html);
  console.log(`Saved ${raceName} HTML to ${filePath}`);
}

// Extend the test fixture to include cookie handling
// Add stealth plugin
chromium.use(StealthPlugin());


async function setup(browser, use) {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36'
  });

  // Load cookies if they exist
  try {
    const cookiesFile = path.join(__dirname, 'cookies.json');
    if (fs.existsSync(cookiesFile)) {
      const cookies = JSON.parse(fs.readFileSync(cookiesFile, 'utf8'));
      await context.addCookies(cookies);
    }
  } catch (error) {
    console.error('Error loading cookies:', error);
  }

  await use(context);
  return context;
}

async function acceptCookieConsent(page) {
  try {
    const button = page.locator('#onetrust-accept-btn-handler');
    if (await button.isVisible({ timeout: 5000 })) {
      await button.click();
    }
  } catch (error) {
    // Ignore any errors - button might not be present
  }
}

async function updateUpcomingRaces(upcomingRaces: ProcessedRaceLink[], openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number; }>, context, mainPage: Page) {
  while (true) {
    const currentTime = new Date();

    // Remove past races and sort remaining ones
    upcomingRaces = upcomingRaces.filter(race => {
      const raceTime = new Date(race.timestamp);
      return raceTime.getTime() > currentTime.getTime();
    }).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    // Find the next upcoming race (will be the first one after filtering and sorting)
    const nextRace = upcomingRaces[0];

    // Calculate seconds until next race
    const secondsUntilNext = nextRace ?
      Math.floor((new Date(nextRace.timestamp).getTime() - currentTime.getTime()) / 1000) :
      0;

    console.log(`Current time: ${formatInTimeZone(currentTime, 'Europe/London', 'HH:mm:ss')} (London) | ${nextRace ?
      `Next race at ${nextRace.text} (${formatInTimeZone(new Date(nextRace.timestamp), 'Europe/London', 'HH:mm:ss')}) - ${secondsUntilNext} seconds remaining` :
      'No upcoming races'}`);

    for (const raceLink of upcomingRaces) {
      await processRace(raceLink, currentTime, openPages, context);
    }

    // Wait 1 second before next check
    await mainPage.waitForTimeout(1000);
  }
  return upcomingRaces;
}

async function processRace(raceLink: ProcessedRaceLink, currentTime: Date, openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number; }>, context) {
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

async function handleError(error: any, openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number; }>, context, browser, mainPage: Page) {
  console.error('Error occurred:', error);

  // Close the context and clean up
  try {
    // Close all race pages first
    for (const raceName in openPages) {
      try {
        const pageInfo = openPages[raceName];
        await pageInfo.page.close();
      } catch (e) {
        console.error(`Error closing race page ${raceName}:`, e);
      }
    }
    await context.close();
  } catch (e) {
    console.error('Error during cleanup:', e);
  }

  // Create new context and page
  context = await browser.newContext();
  mainPage = await context.newPage();
  openPages = {};

  // Wait 10 seconds before retrying
  await new Promise(resolve => setTimeout(resolve, 10000));
  return { openPages, context, mainPage };
}

function processDatesToLocalTZ(raceLinks: RaceLink[]) {
  const processedLinks: ProcessedRaceLink[] = [];
  for (const link of raceLinks) {
    if (!link.text || !link.href) continue;

    // Extract time from text (e.g., "16:34 Romford")
    const timeMatch = link.text.match(/^(\d{2}:\d{2})/);
    if (!timeMatch) continue;

    const timeStr = timeMatch[1];
    const [hours, minutes] = timeStr.split(':').map(Number);

    // Get current time in London timezone
    const now = new Date();
    const londonTime = formatInTimeZone(now, 'Europe/London', 'HH:mm');
    const [currentHours, currentMinutes] = londonTime.split(':').map(Number);

    // Create race time in London timezone, treating the hours/minutes as London time
    const today = new Date();
    const raceDate = set(today, {
      hours: hours - (today.getTimezoneOffset() - (-60)) / 60, // Convert London time to local time
      minutes,
      seconds: 0,
      milliseconds: 0
    });

    // If race time is earlier than current time in London, it must be tomorrow
    if (hours < currentHours || (hours === currentHours && minutes <= currentMinutes)) {
      processedLinks.push({
        ...link,
        timestamp: addDays(raceDate, 1).toISOString()
      });
    } else {
      processedLinks.push({
        ...link,
        timestamp: raceDate.toISOString()
      });
    }
  };
  return processedLinks;
}

async function getRaces(mainPage: Page) {
  return await mainPage.evaluate(() => {
    const links = Array.from(document.querySelectorAll('a.race-link'));
    console.log('Found race links:', links.length);
    return links.map(link => {
      const href = link.getAttribute('href') || '';
      const text = link.textContent?.trim() || '';
      console.log('Race link:', { href, text });
      return { href, text };
    });
  }) as RaceLink[];
}
