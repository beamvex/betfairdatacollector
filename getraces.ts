import { Page } from "@playwright/test";
import { RaceLink } from "./types";

export async function getRaces(mainPage: Page) {
  console.log("Waiting for race links...");
  await mainPage.waitForSelector("a.race-link");

  return (await mainPage.evaluate(() => {
    const links = Array.from(document.querySelectorAll("a.race-link"));
    console.log("Found race links:", links.length);
    return links.map((link) => {
      const href = link.getAttribute("href") || "";
      const text = link.textContent?.trim() || "";
      console.log("Race link:", { href, text });
      return { href, text };
    });
  })) as RaceLink[];
}
