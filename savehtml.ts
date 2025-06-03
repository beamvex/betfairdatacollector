import { Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export async function saveRaceHtml(page: Page, saveTime: Date, raceName: string) {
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
