import { test as base, expect, Page } from '@playwright/test';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as fs from 'fs';
import * as path from 'path';
import { formatInTimeZone } from 'date-fns-tz';
import { set, addDays } from 'date-fns';

import { RaceLink, ProcessedRaceLink } from './types';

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

import { saveRaceHtml } from './savehtml';

// Extend the test fixture to include cookie handling
// Add stealth plugin
import { setup, acceptCookieConsent } from './setup';

import { updateUpcomingRaces } from './updateUpcomingRaces';

import { processRace } from './processRace';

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

import { processDatesToLocalTZ } from './processDatesToLocalTZ';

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
