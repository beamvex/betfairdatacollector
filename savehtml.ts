import { Page } from "@playwright/test";
import { insertRace, insertRaceData, findRace } from "./db/database";
import { formatInTimeZone } from "date-fns-tz";
import * as fs from "fs";

export async function saveRaceHtml(
  page: Page,
  saveTime: Date,
  raceName: string
) {
  let html = await page.content();

  // Remove all script tags and their contents
  html = html.replace(
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    ""
  );

  // Remove noscript tags and their contents
  html = html.replace(
    /<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi,
    ""
  );

  // Remove SVG tags and their contents (could contain JavaScript)
  html = html.replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, "");

  // Remove inline JavaScript events (onclick, onload, etc)
  html = html.replace(/\son\w+\s*=\s*(["'])(?:.*?)\1/g, "");
  html = html.replace(/\son\w+\s*=\s*(?:[^\s>"']+)/g, "");

  // Remove javascript: URLs
  html = html.replace(/javascript:\s*[^"'\s>]*/gi, "");

  // Remove data attributes that might contain JavaScript
  html = html.replace(/\sdata-[a-zA-Z-]+\s*=\s*(["'])(?:.*?)\1/g, "");
  html = html.replace(/\sdata-[a-zA-Z-]+\s*=\s*(?:[^\s>"']+)/g, "");

  // Remove any remaining inline event handlers we might have missed
  html = html.replace(
    /\s(?:on[a-zA-Z]+|formaction|href)\s*=\s*(["'])(?:javascript:)?(?:.*?)\1/gi,
    ""
  );

  // Clean up any empty attributes and multiple spaces
  html = html.replace(/\s+/g, " ").replace(/\s*>/g, ">");

  fs.writeFileSync(`./html/${raceName}.html`, html);

  const venue = "betfair";
  const raceType = "greyhound";

  const raceTime = `${String(saveTime.getHours()).padStart(2, "0")}:${String(saveTime.getMinutes()).padStart(2, "0")}`;

  // Check if race exists
  const existingRaceId = await findRace(
    venue.trim(),
    raceTime,
    formatInTimeZone(saveTime, "Europe/London", "yyyy-MM-dd")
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

  console.log(
    `Saved ${raceName} data to PostgreSQL (Race ID: ${raceId}, Data ID: ${dataId})`
  );
}
