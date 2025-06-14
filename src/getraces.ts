import { Page } from "@playwright/test";
import { RaceLink } from "./types";
import logger from "./logger";

export async function getRaces(mainPage: Page) {
  logger.info("Waiting for race links...");
  await mainPage.waitForSelector("a.race-link");

  const raceLinks = (await mainPage.evaluate(() => {
    const links = Array.from(document.querySelectorAll("a.race-link"));
    return links.map((link) => ({
      href: link.getAttribute("href") || "",
      text: link.textContent?.trim() || "",
    }));
  })) as RaceLink[];

  logger.info("Found race links:", raceLinks.length);
  raceLinks.forEach((link) => logger.info("Race link:", link));
  return raceLinks;
}
