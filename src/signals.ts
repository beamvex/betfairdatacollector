// Using a single function to handle multiple signals
function handle(signal: string) {
  logger.info(`Received ${signal}`);
  running = false;
}

process.on("SIGTERM", handle);
process.on("SIGINT", handle);

import logger from "./logger";
let running = true;

async function main() {
  while (running) {
    logger.info("Running...");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

main();
