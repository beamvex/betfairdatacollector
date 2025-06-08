import { Browser, BrowserContext, Page } from "playwright";
import { MainLoopHandles, runCycle } from "./mainLoop";
import { startApiServer, updateApiState } from "./apiServer";
import { handleError as originalHandleError } from "./handleerrors";
import { banner } from "./tuitools";
import { RunContext } from "./interfaces";
import { setupBrowser, cleanUp } from "./browser";

import { acceptCookieConsent } from "./cookies";

async function mainProcess(runContext: RunContext) {
  try {
    banner();
    let handles: MainLoopHandles = {
      browser: runContext.browser!,
      context: runContext.context!,
      mainPage: runContext.mainPage!,
      openPages: runContext.openPages,
      upcomingRaces: [],
    };

    const updatedHandles = await runCycle(
      handles,
      setupBrowser,
      acceptCookieConsent
    );
    runContext.browser = updatedHandles.browser;
    runContext.context = updatedHandles.context;
    runContext.mainPage = updatedHandles.mainPage;
    runContext.openPages = updatedHandles.openPages;

    updateApiState({
      browser: runContext.browser,
      context: runContext.context,
      mainPage: runContext.mainPage,
      openPages: runContext.openPages,
      upcomingRaces: updatedHandles.upcomingRaces,
    });
  } catch (error) {
    await handleLoopError(error, runContext);
  }
}

async function handleLoopError(error: unknown, runContext: RunContext) {
  console.error("Error in main loop:", error);

  if (runContext.browser && runContext.context && runContext.mainPage) {
    const errorResult = await originalHandleError(
      error,
      runContext.openPages,
      runContext.context,
      runContext.browser,
      runContext.mainPage
    );

    runContext.openPages = errorResult.openPages;
    runContext.context = errorResult.context;
    runContext.mainPage = errorResult.mainPage;
    if (errorResult.browser) runContext.browser = errorResult.browser;

    console.log("Recovered from error using handleError.");
  } else {
    console.error(
      "Cannot recover with handleError, attempting full restart..."
    );
    if (runContext.browser?.isConnected()) {
      await runContext.browser
        .close()
        .catch((e) =>
          console.error("Error closing browser during full recovery:", e)
        );
    }
    const setup = await setupBrowser();
    runContext.browser = setup.browser;
    runContext.context = setup.context;
    runContext.mainPage = setup.mainPage;
    runContext.openPages = {};
    console.log("Full browser setup restart complete.");
  }
}


async function main() {
  const runContext: RunContext = {
    browser: null,
    context: null,
    mainPage: null,
    openPages: {},
  };

  await startApiServer();

  try {
    const setup = await setupBrowser();
    runContext.browser = setup.browser;
    runContext.context = setup.context;
    runContext.mainPage = setup.mainPage;
    while (true) {
      await mainProcess(runContext);
    }
  } catch (error) {
    console.error("Critical error in main execution:", error);
  } finally {
    await cleanUp(runContext);
  }
}

main().catch((error) => {
  console.error("Unhandled error at top level:", error);
  process.exit(1);
});
