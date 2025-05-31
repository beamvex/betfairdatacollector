import { chromium } from 'playwright-extra';
import { test as base, expect } from '@playwright/test';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs';
import path from 'path';

// Extend the test fixture to include cookie handling
// Add stealth plugin
chromium.use(StealthPlugin());

const test = base.extend({
  context: async ({ browser }, use) => {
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

test('collect race links continuously', async ({ page, context }) => {
  while (true) { // Run forever
    try {
      console.log('Navigating to page');
      await page.goto('https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339');
      await acceptCookieConsent(page);

      // Wait for race links to be available
      await page.waitForSelector('a.race-link', { timeout: 30000 });

      // Collect all race links
      const raceLinks = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a.race-link'));
        return links.map(link => ({
          href: link.getAttribute('href'),
          text: link.textContent?.trim() || '',
          timestamp: (() => {
            const timeStr = link.textContent?.trim() || '';
            const [hours, minutes] = timeStr.split(':').map(Number);
            const today = new Date();
            today.setHours(hours || 0, minutes || 0, 0, 0);
            return today.toISOString();
          })()
        }));
      });

      // Save to JSON file
      const outputPath = path.join(__dirname, 'race-links.json');
      fs.writeFileSync(outputPath, JSON.stringify(raceLinks, null, 2));
      console.log(`Saved ${raceLinks.length} race links to ${outputPath}`);

      // sort the race links by timestamp
      raceLinks.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      // Process race links continuously
      const openPages = new Map(); // Track open pages
      
      while (true) {
        const now = new Date();
        
        for (const raceLink of raceLinks) {
          const raceTime = new Date(raceLink.timestamp);
          const timeUntilRace = raceTime.getTime() - now.getTime();
          const timeAfterRace = now.getTime() - raceTime.getTime();
          
          // Open page 2 minutes before race if not already open
          if (timeUntilRace <= 120000 && timeUntilRace > 0 && !openPages.has(raceLink.text)) {
            console.log(`Opening race at ${raceLink.text} (${raceTime.toISOString()})`);
            const newPage = await context.newPage();
            await newPage.goto(`https://www.betfair.com/exchange/plus/${raceLink.href}`);
            openPages.set(raceLink.text, { page: newPage, raceTime });
          }
          
          // Close page 5 minutes after race
          if (timeAfterRace >= 300000 && openPages.has(raceLink.text)) {
            console.log(`Closing race at ${raceLink.text}`);
            const pageInfo = openPages.get(raceLink.text);
            await pageInfo.page.close();
            openPages.delete(raceLink.text);
          }
        }
        
        // Wait 1 second before next check
        await page.waitForTimeout(1000);
      }

      // Wait 5 minutes before checking for new races
      console.log('Waiting 5 minutes before checking for new races...');
      await page.waitForTimeout(5 * 60 * 1000);
      
    } catch (error) {
      console.error('Error occurred:', error);
      // Wait 1 minute before retrying on error
      await page.waitForTimeout(60 * 1000);
    }
  }
});


 