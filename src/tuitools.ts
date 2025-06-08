import * as ansi from "ansi-escape-sequences";
import { formatInTimeZone } from "date-fns-tz";

export const banner = () => {
  console.log(ansi.erase.display(2));
  console.log(ansi.cursor.position(1, 1));
  console.log(
    ansi.style.reset +
      ansi.style.bold +
      ansi.style["bg-green"] +
      ansi.style.black +
      "  Betfair Data Collector".padEnd(120) +
      formatInTimeZone(new Date(), "Europe/London", "HH:mm:ss").padStart(10) +
      "  " +
      ansi.style.reset,
  );
  console.log(
    ansi.style.reset +
      ansi.style.bold +
      ansi.style.green +
      "  ======================================  " +
      ansi.style.reset,
  );
  console.log();
};
