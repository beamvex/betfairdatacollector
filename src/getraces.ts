import { Page } from "@playwright/test";
import { RaceLink } from "./types";
import logger from "./logger";

export async function getRaces(mainPage: Page) {
  logger.info("Waiting for race links...");
  await mainPage.waitForSelector("a.race-link");

  return (await mainPage.evaluate(() => {
    const links = Array.from(document.querySelectorAll("a.race-link"));
    logger.info("Found race links:", links.length);
    return links.map((link) => {
      const href = link.getAttribute("href") || "";
      const text = link.textContent?.trim() || "";
      logger.info("Race link:", { href, text });
      return { href, text };
    });
  })) as RaceLink[];
}
