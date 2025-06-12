import * as ansi from "ansi-escape-sequences";
import { formatInTimeZone } from "date-fns-tz";
import logger from "./logger";

export const banner = () => {
  logger.info(ansi.erase.display(2));
  logger.info(ansi.cursor.position(1, 1));
  logger.info(
    ansi.style.reset +
      ansi.style.bold +
      ansi.style["bg-green"] +
      ansi.style.black +
      "  Betfair Data Collector".padEnd(120) +
      formatInTimeZone(new Date(), "Europe/London", "HH:mm:ss").padStart(10) +
      "  " +
      ansi.style.reset,
  );
  logger.info(
    ansi.style.reset +
      ansi.style.bold +
      ansi.style.green +
      "  ======================================  " +
      ansi.style.reset,
  );
  logger.info("Printing table...");
};
