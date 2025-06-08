import { runCycle } from "./mainLoop";
import { startApiServer, updateApiState } from "./apiServer";
import { handleLoopError } from "./handleerrors";
import { banner } from "./tuitools";
import { RunContext } from "./interfaces";
import { setupBrowser, cleanUp } from "./browser";

import { acceptCookieConsent } from "./cookies";

async function mainProcess(runContext: RunContext) {
  try {
    banner();
    let handles: RunContext = {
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

async function main() {
  const runContext: RunContext = {
    browser: null,
    context: null,
    mainPage: null,
    openPages: {},
    upcomingRaces: [],
  };

  await startApiServer();

  try {
    await setupBrowser(runContext);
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
