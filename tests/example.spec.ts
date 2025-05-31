import { test as base, Page } from '@playwright/test';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs';
import path from 'path';
import { toDate } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';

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
      const rawRaceLinks = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a.race-link'));
        return links.map(link => ({
          href: link.getAttribute('href'),
          text: link.textContent?.trim() || ''
        }));
      });

      // Process timestamps outside browser context
      // Get current time in London
      const now = new Date();
      const londonTime = formatInTimeZone(now, 'Europe/London', 'yyyy-MM-dd');
      const currentLondonTime = formatInTimeZone(now, 'Europe/London', 'HH:mm:ss');
      const [currentHours, currentMinutes] = currentLondonTime.split(':').map(Number);

      const raceLinks = rawRaceLinks.map(link => {
        const timeStr = link.text;
        const [hours, minutes] = timeStr.split(':').map(Number);
        
        // Create date string in London timezone
        let dateStr = `${londonTime}T${timeStr.padStart(5, '0')}:00+01:00`;
        let raceDate = new Date(dateStr);
        
        // If race time is earlier than current time, it must be tomorrow
        if (hours < currentHours || (hours === currentHours && minutes <= currentMinutes)) {
          raceDate = new Date(raceDate.getTime() + 24 * 60 * 60 * 1000);
        }
        
        return {
          ...link,
          timestamp: raceDate.toISOString()
        };
      });

      // Save to JSON file
      const outputPath = path.join(__dirname, 'race-links.json');
      fs.writeFileSync(outputPath, JSON.stringify(raceLinks, null, 2));
      console.log(`Saved ${raceLinks.length} race links to ${outputPath}`);

      // Process race links continuously
      const openPages:Record<string, { page: Page, raceTime: Date, lastSaveTime: number }> = {}; // Track open pages
      let upcomingRaces = [...raceLinks]; // Create a copy of race links to modify
      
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
          const raceTime = new Date(raceLink.timestamp);
          const timeUntilRace = raceTime.getTime() - currentTime.getTime();
          const timeAfterRace = currentTime.getTime() - raceTime.getTime();
          
          //console.log(`Race ${raceLink.text} (${formatInTimeZone(raceTime, 'Europe/London', 'HH:mm:ss')}) - ${timeUntilRace / 1000} seconds until race`);
          //console.log('openPages', Object.keys(openPages));
          // Save HTML content every second for open races
          if (openPages[raceLink.text]) {
            const pageInfo = openPages[raceLink.text];
            const timeSinceLastSave = Date.now() - pageInfo.lastSaveTime;
            if (timeSinceLastSave >= 1000) { // Save every second
              try {
                await saveRaceHtml(pageInfo.page, new Date(), raceLink.text);
                pageInfo.lastSaveTime = Date.now();
              } catch (error) {
                console.error(`Error saving HTML for race ${raceLink.text}:`, error);
              }
            }
          }

          // Open page 2 minutes before race if not already open
          if (timeUntilRace <= 120000 && timeUntilRace > 0 && !openPages[raceLink.text]) {
            console.log(`Opening race at ${raceLink.text} (${raceTime.toISOString()})`);
            const newPage = await context.newPage();
            await newPage.goto(`https://www.betfair.com/exchange/plus/${raceLink.href}`);
            // Save initial HTML content
            await saveRaceHtml(newPage, new Date(), raceLink.text);
            openPages[raceLink.text] =  { 
              page: newPage, 
              raceTime,
              lastSaveTime: Date.now() 
            };
           }
          
          // Close page 5 minutes after race
          if (timeAfterRace >= 300000 && openPages[raceLink.text]) {
            console.log(`Closing race at ${raceLink.text}`);
            const pageInfo = openPages[raceLink.text];
            await pageInfo.page.close();
            delete openPages[raceLink.text];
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


 