import { Page, Browser, BrowserContext } from "@playwright/test";
import { RunContext } from "./interfaces";
import { setupBrowser } from "./browser";
import logger from "./logger";

export async function handleLoopError(error: unknown, runContext: RunContext) {
  logger.error("Error in main loop:", error);

  if (runContext.browser && runContext.context && runContext.mainPage) {
    const errorResult = await handleError(
      error,
      runContext.openPages,
      runContext.context,
      runContext.browser,
      runContext.mainPage,
    );

    runContext.openPages = errorResult.openPages;
    runContext.context = errorResult.context;
    runContext.mainPage = errorResult.mainPage;
    if (errorResult.browser) runContext.browser = errorResult.browser;

    logger.info("Recovered from error using handleError.");
  } else {
    logger.error(
      "Cannot recover with handleError, attempting full restart...",
    );
    if (runContext.browser?.isConnected()) {
      await runContext.browser
        .close()
        .catch((e) =>
          logger.error("Error closing browser during full recovery:", e),
        );
    }
    await setupBrowser(runContext);
    runContext.openPages = {};
    logger.info("Full browser setup restart complete.");
  }
}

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
  logger.error("Error occurred:", error);

  // Close the context and clean up
  try {
    // Close all race pages first
    for (const raceName in openPages) {
      try {
        const pageInfo = openPages[raceName];
        await pageInfo.page.close();
      } catch (e) {
        logger.error(`Error closing race page ${raceName}:`, e);
      }
    }
    await context.close();
  } catch (e) {
    logger.error("Error during cleanup:", e);
  }

  // Create new context and page
  context = await browser.newContext();
  mainPage = await context.newPage();
  openPages = {};

  // Wait 10 seconds before retrying
  await new Promise((resolve) => setTimeout(resolve, 10000));
  return { openPages, context, mainPage, browser };
}
