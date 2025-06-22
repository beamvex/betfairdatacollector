import { runCycle } from "./mainLoop";
import { startApiServer, shutdownApiServer } from "./apiServer";
import { handleLoopError } from "./handleerrors";
import { RunContext } from "./interfaces";
import { setupBrowser, cleanUp } from "./browser";
import logger from "./logger";

async function mainProcess(runContext: RunContext) {
  try {
    await runCycle(runContext);
  } catch (error) {
    //print stack trace
    logger.error(error);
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
    //    while (true) {
    await mainProcess(runContext);
    //    }
  } catch (error) {
    logger.error({ err: error }, "Critical error in main execution:");
  } finally {
    await cleanUp(runContext);
    await shutdownApiServer();
  }
}

main().catch((error) => {
  logger.error({ err: error }, "Unhandled error at top level:");
  process.exit(1);
});
