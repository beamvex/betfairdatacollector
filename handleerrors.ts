import { Page, Browser, BrowserContext } from "@playwright/test";

export async function handleError(
  error: any,
  openPages: Record<
    string,
    { page: Page; raceTime: Date; lastSaveTime: number }
  >,
  context: BrowserContext,
  browser: Browser,
  mainPage: Page,
) {
  console.error("Error occurred:", error);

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
    console.error("Error during cleanup:", e);
  }

  // Create new context and page
  context = await browser.newContext();
  mainPage = await context.newPage();
  openPages = {};

  // Wait 10 seconds before retrying
  await new Promise((resolve) => setTimeout(resolve, 10000));
  return { openPages, context, mainPage, browser };
}
