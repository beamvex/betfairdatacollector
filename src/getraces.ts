import { Page } from "@playwright/test";
import { RaceLink } from "./types";
import logger from "./logger";

export async function getRaces(mainPage: Page) {
  try {
    logger.info("Waiting for race links...");
    // Set a reasonable timeout for waiting for race links
    const timeout = 30000; // 30 seconds

    try {
      // Wait for race links with timeout
      await mainPage.waitForSelector("a.race-link", { timeout });
    } catch (error) {
      // If timeout occurs waiting for race links
      logger.warn({ err: error }, "Timeout waiting for race links");
      return [];
    }

    // Try to get race links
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
  } catch (error) {
    // Catch any other errors and return empty array
    logger.error({ err: error }, "Error getting race links");
    return [];
  }
}
